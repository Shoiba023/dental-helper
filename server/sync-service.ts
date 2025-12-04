/**
 * DentalLeadGenius Sync Service
 * 
 * Handles syncing leads to the external DentalLeadGenius API with:
 * - Clinic auto-creation and mapping
 * - Exponential backoff retry logic
 * - Per-lead status tracking
 * - Batch sync with fallback to individual sync
 * - Duplicate detection (update instead of create)
 * - Comprehensive logging
 */

import type { Lead, SyncStatus } from "@shared/schema";
import { isSyncConfigured as configIsSyncConfigured, getSyncUrl, getSyncApiKey } from "./config";
import { storage } from "./storage";

const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1000;
const DEFAULT_BATCH_SIZE = 25;

// Clinic cache to avoid redundant API calls
interface DLGClinic {
  id: number;
  name: string;
  city: string;
  state: string | null;
}

const clinicCache: Map<string, DLGClinic> = new Map();

// Clinic ID mapping: Maps our lead ID or clinic key to DentalLeadGenius clinic ID
// Key can be: googleMapsUrl OR "name|city|state"
const clinicIdMapping: Map<string, string> = new Map();

// Outgoing clinic payload for the new /api/external/clinics/sync endpoint
interface OutgoingClinicPayload {
  externalId?: string;
  name: string;
  city: string;
  state: string;
  country: string;
  email?: string | null;
  phone?: string | null;
  websiteUrl?: string | null;
  googleMapsUrl?: string | null;
}

// Response from /api/external/clinics/sync
interface ClinicSyncResponse {
  clinics: Array<{
    externalId?: string;
    clinicId: string;
  }>;
}

// Track clinic endpoint availability
let clinicEndpointsAvailable: boolean | null = null; // null = not tested yet
let clinicEndpointsLastChecked: Date | null = null;
let clinicEndpointsError: string | null = null;

export interface SyncResult {
  success: boolean;
  leadId: number;
  importedCount?: number;
  updatedCount?: number;
  error?: string;
  retriesUsed?: number;
}

export interface BulkSyncResult {
  success: boolean;
  importedCount: number;
  updatedCount: number;
  failedCount: number;
  syncedLeadIds: number[];
  failedLeadIds: number[];
  clinicsCreated?: number;
  error?: string;
  retriesUsed?: number;
}

export interface RunSyncResult {
  success: boolean;
  syncedCount: number;
  failedCount: number;
  skippedCount: number;
  clinicsCreated?: number;
  message: string;
  details?: {
    syncedLeadIds: number[];
    failedLeadIds: number[];
  };
}

interface DLGLeadPayload {
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  address: string | null;
  googleMapsUrl: string | null;
  rating: string | null;
  notes: string | null;
  status: string;
  source: string;
  marketingOptIn: boolean;
  clinicId?: string | number; // Can be numeric ID or UUID string
}

function log(level: "info" | "warn" | "error", message: string, data?: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [DLG-SYNC] [${level.toUpperCase()}]`;
  const dataStr = data ? ` ${JSON.stringify(data)}` : "";
  
  if (level === "error") {
    console.error(`${prefix} ${message}${dataStr}`);
  } else if (level === "warn") {
    console.warn(`${prefix} ${message}${dataStr}`);
  } else {
    console.log(`${prefix} ${message}${dataStr}`);
  }
}

function mapLeadStatusForDLG(status: string | null | undefined): string {
  // DentalLeadGenius expects lowercase: 'new' | 'contacted' | 'replied' | 'demo_booked' | 'won' | 'lost'
  const statusMap: Record<string, string> = {
    new: "new",
    contacted: "contacted",
    replied: "replied",
    demo_booked: "demo_booked",
    won: "won",
    lost: "lost",
    qualified: "contacted",
    not_interested: "lost",
  };
  return statusMap[status?.toLowerCase() || "new"] || "new";
}

/**
 * Check if a lead appears to be test/dummy data
 * Returns true if the lead looks like real data, false if it appears to be test data
 */
export function isRealClinicData(lead: Lead): boolean {
  const name = lead.clinicName?.toLowerCase() || "";
  const source = lead.source?.toLowerCase() || "";
  
  // Check for test patterns
  const testPatterns = [
    /^test\s/i,
    /test\s*dental\s*clinic/i,
    /dummy/i,
    /sample/i,
    /fake/i,
    /placeholder/i,
    /example/i,
  ];
  
  for (const pattern of testPatterns) {
    if (pattern.test(name)) {
      return false;
    }
  }
  
  // Check source for test indicators
  if (source.includes("test") && !source.includes("latest")) {
    return false;
  }
  
  // Must have at least a name and either googleMapsUrl or city
  if (!lead.clinicName || (!lead.googleMapsUrl && !lead.city)) {
    return false;
  }
  
  return true;
}

/**
 * Get clinic key for mapping - uses googleMapsUrl if available, otherwise name|city|state
 * Defined early so it can be used in prepareLeadPayload
 */
function getClinicMappingKey(lead: Lead): string {
  if (lead.googleMapsUrl) {
    return `url:${lead.googleMapsUrl}`;
  }
  return `name:${lead.clinicName?.toLowerCase().trim()}|${lead.city?.toLowerCase().trim() || ""}|${lead.state?.toLowerCase().trim() || ""}`;
}

function prepareLeadPayload(lead: Lead): DLGLeadPayload {
  const payload: DLGLeadPayload = {
    name: lead.clinicName,
    contactPerson: lead.contactPerson || null,
    phone: lead.phone || null,
    email: lead.email || null,
    website: lead.website || null,
    city: lead.city || null,
    state: lead.state || null,
    country: lead.country || null,
    address: lead.address || null,
    googleMapsUrl: lead.googleMapsUrl || null,
    rating: lead.rating != null ? String(lead.rating) : null,
    notes: lead.notes || null,
    status: mapLeadStatusForDLG(lead.status),
    source: lead.source || "Dental Maps Lead Helper",
    marketingOptIn: true, // Always true - leads from Google Maps are opted-in for marketing
  };
  
  // Try to attach clinicId from our mapping (if clinics were synced first)
  const mappingKey = getClinicMappingKey(lead);
  const dlgClinicId = clinicIdMapping.get(mappingKey);
  if (dlgClinicId) {
    // Convert to number if it looks numeric, otherwise keep as string
    const numericId = Number(dlgClinicId);
    payload.clinicId = !isNaN(numericId) ? numericId : dlgClinicId;
    log("info", `Attaching clinicId ${dlgClinicId} to lead ${lead.id} from mapping`);
  } else {
    log("warn", `No clinicId mapping found for lead ${lead.id} (${lead.clinicName}). Sync clinics first.`);
  }
  
  return payload;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  options: RequestInit,
  context: string
): Promise<{ response: Response | null; error: string | null; retriesUsed: number }> {
  let lastError: string | null = null;
  
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      if (attempt > 0) {
        const backoffMs = INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1);
        log("info", `Retry attempt ${attempt + 1}/${MAX_RETRIES} after ${backoffMs}ms backoff`, { context });
        await sleep(backoffMs);
      }
      
      const response = await fetch(url, options);
      
      if (response.status === 401) {
        return { response: null, error: "Invalid API key for DentalLeadGenius", retriesUsed: attempt };
      }
      
      if (response.status >= 500) {
        lastError = `Server error: ${response.status}`;
        log("warn", `Server error on attempt ${attempt + 1}`, { status: response.status, context });
        continue;
      }
      
      return { response, error: null, retriesUsed: attempt };
    } catch (error: any) {
      lastError = error.message || "Network error";
      log("warn", `Network error on attempt ${attempt + 1}`, { error: lastError, context });
      
      if (attempt === MAX_RETRIES - 1) {
        break;
      }
    }
  }
  
  return { response: null, error: lastError || "Max retries exceeded", retriesUsed: MAX_RETRIES };
}

export function isSyncConfigured(): boolean {
  return configIsSyncConfigured();
}

function getClinicCacheKey(city: string | null | undefined, state: string | null | undefined): string {
  return `${(city || "").toLowerCase().trim()}|${(state || "").toLowerCase().trim()}`;
}

function getBaseUrl(): string {
  const syncUrl = getSyncUrl();
  if (!syncUrl) return "";
  // Extract base URL from various endpoint formats
  return syncUrl
    .replace("/api/external/leads/import", "")
    .replace("/api/external/clinics/leads/sync", "");
}

/**
 * Check if a response is HTML (indicates endpoint doesn't exist)
 */
function isHtmlResponseText(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  return trimmed.startsWith("<!doctype") || trimmed.startsWith("<html");
}

/**
 * Fetch all clinics from DentalLeadGenius and populate the cache
 * Also tests and tracks clinic endpoint availability
 */
async function fetchAllClinics(): Promise<DLGClinic[]> {
  const baseUrl = getBaseUrl();
  const apiKey = getSyncApiKey();
  
  if (!baseUrl || !apiKey) {
    log("warn", "Cannot fetch clinics - sync not configured");
    clinicEndpointsAvailable = false;
    clinicEndpointsError = "Sync not configured";
    return [];
  }
  
  try {
    const response = await fetch(`${baseUrl}/api/external/clinics`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
    });
    
    clinicEndpointsLastChecked = new Date();
    
    // Get response text first to check for HTML
    const responseText = await response.text();
    
    // Check if we got HTML back (endpoint doesn't exist)
    if (isHtmlResponseText(responseText)) {
      log("warn", "Clinic endpoint returned HTML - endpoint not available on DentalLeadGenius");
      clinicEndpointsAvailable = false;
      clinicEndpointsError = "Clinic endpoints not available on DentalLeadGenius. Add /api/external/clinics endpoint.";
      return [];
    }
    
    if (!response.ok) {
      log("warn", `Failed to fetch clinics: ${response.status}`);
      clinicEndpointsAvailable = false;
      clinicEndpointsError = `API returned ${response.status}`;
      return [];
    }
    
    // Try to parse JSON
    let data;
    try {
      data = JSON.parse(responseText);
    } catch {
      log("warn", "Clinic endpoint returned non-JSON response");
      clinicEndpointsAvailable = false;
      clinicEndpointsError = "Invalid JSON response from clinic endpoint";
      return [];
    }
    
    const clinics: DLGClinic[] = data.clinics || data || [];
    
    clinicCache.clear();
    for (const clinic of clinics) {
      const key = getClinicCacheKey(clinic.city, clinic.state);
      clinicCache.set(key, clinic);
    }
    
    // Endpoints are available!
    clinicEndpointsAvailable = true;
    clinicEndpointsError = null;
    
    log("info", `Loaded ${clinics.length} clinics into cache`);
    return clinics;
  } catch (error: any) {
    log("error", `Error fetching clinics: ${error.message}`);
    clinicEndpointsAvailable = false;
    clinicEndpointsError = error.message || "Network error";
    return [];
  }
}

/**
 * Find or create a clinic in DentalLeadGenius
 * Returns the clinic_id or null if failed
 * Skips if clinic endpoints are known to be unavailable
 */
async function findOrCreateClinic(city: string, state: string | null): Promise<number | null> {
  // Skip if we already know endpoints aren't available
  if (clinicEndpointsAvailable === false) {
    return null;
  }
  
  const cacheKey = getClinicCacheKey(city, state);
  
  if (clinicCache.has(cacheKey)) {
    const cached = clinicCache.get(cacheKey)!;
    log("info", `Using cached clinic`, { clinicId: cached.id, city, state });
    return cached.id;
  }
  
  const baseUrl = getBaseUrl();
  const apiKey = getSyncApiKey();
  
  if (!baseUrl || !apiKey) {
    return null;
  }
  
  // Try lookup first
  try {
    const lookupResponse = await fetch(`${baseUrl}/api/external/clinics/lookup?city=${encodeURIComponent(city)}&state=${encodeURIComponent(state || "")}`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
    });
    
    const lookupText = await lookupResponse.text();
    
    // Check for HTML response (endpoint doesn't exist)
    if (isHtmlResponseText(lookupText)) {
      log("warn", "Clinic lookup endpoint returned HTML - not available");
      clinicEndpointsAvailable = false;
      clinicEndpointsError = "Clinic lookup endpoint not available";
      clinicEndpointsLastChecked = new Date();
      return null;
    }
    
    if (lookupResponse.ok) {
      try {
        const data = JSON.parse(lookupText);
        if (data.clinic) {
          const clinic: DLGClinic = data.clinic;
          clinicCache.set(cacheKey, clinic);
          clinicEndpointsAvailable = true;
          clinicEndpointsError = null;
          log("info", `Found existing clinic`, { clinicId: clinic.id, city, state });
          return clinic.id;
        }
      } catch {
        log("warn", "Invalid JSON from clinic lookup");
      }
    }
  } catch (error: any) {
    log("warn", `Clinic lookup failed: ${error.message}`);
  }
  
  // Try to create the clinic
  try {
    const createResponse = await fetch(`${baseUrl}/api/external/clinics`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        name: `${city}${state ? `, ${state}` : ""} Dental Clinics`,
        city: city,
        state: state || null,
      }),
    });
    
    const createText = await createResponse.text();
    
    // Check for HTML response
    if (isHtmlResponseText(createText)) {
      log("warn", "Clinic create endpoint returned HTML - not available");
      clinicEndpointsAvailable = false;
      clinicEndpointsError = "Clinic create endpoint not available";
      clinicEndpointsLastChecked = new Date();
      return null;
    }
    
    if (createResponse.ok) {
      try {
        const data = JSON.parse(createText);
        const clinic: DLGClinic = data.clinic || data;
        clinicCache.set(cacheKey, clinic);
        clinicEndpointsAvailable = true;
        clinicEndpointsError = null;
        log("info", `Created new clinic`, { clinicId: clinic.id, city, state });
        return clinic.id;
      } catch {
        log("warn", "Invalid JSON from clinic create response");
      }
    } else {
      log("error", `Failed to create clinic: ${createResponse.status}`, { errorText: createText.substring(0, 200) });
    }
  } catch (error: any) {
    log("error", `Clinic creation failed: ${error.message}`);
  }
  
  return null;
}

/**
 * Clear the clinic cache (useful for testing or forcing refresh)
 */
export function clearClinicCache(): void {
  clinicCache.clear();
  clinicIdMapping.clear();
  log("info", "Clinic cache and ID mapping cleared");
}

/**
 * Extract unique clinics from leads for bulk sync to DentalLeadGenius
 * Returns array of unique clinic payloads
 */
export function extractUniqueClinicsFromLeads(leads: Lead[]): OutgoingClinicPayload[] {
  const clinicMap = new Map<string, OutgoingClinicPayload>();
  
  for (const lead of leads) {
    // Create a unique key based on googleMapsUrl or name+city+state
    const key = getClinicMappingKey(lead);
    
    // Skip if we already have this clinic
    if (clinicMap.has(key)) continue;
    
    // Create clinic payload
    const clinic: OutgoingClinicPayload = {
      externalId: key, // Use the mapping key as externalId for tracking
      name: lead.clinicName,
      city: lead.city || "",
      state: lead.state || "",
      country: lead.country || "USA",
      email: lead.email || null,
      phone: lead.phone || null,
      websiteUrl: lead.website || null,
      googleMapsUrl: lead.googleMapsUrl || null,
    };
    
    clinicMap.set(key, clinic);
  }
  
  log("info", `Extracted ${clinicMap.size} unique clinics from ${leads.length} leads`);
  return Array.from(clinicMap.values());
}

/**
 * Sync a single batch of clinics to DentalLeadGenius
 */
async function syncClinicBatchToDLG(clinics: OutgoingClinicPayload[], baseUrl: string, apiKey: string): Promise<{
  success: boolean;
  mappings: Map<string, string>;
  error?: string;
}> {
  try {
    const response = await fetch(`${baseUrl}/api/external/clinics/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ clinics }),
    });
    
    clinicEndpointsLastChecked = new Date();
    
    // Get response text first to check for HTML
    const responseText = await response.text();
    
    // Check if we got HTML back (endpoint doesn't exist)
    if (isHtmlResponseText(responseText)) {
      log("warn", "Clinic sync endpoint returned HTML - endpoint not available on DentalLeadGenius");
      clinicEndpointsAvailable = false;
      clinicEndpointsError = "Clinic sync endpoint not available. Add POST /api/external/clinics/sync endpoint.";
      return { success: false, mappings: new Map(), error: clinicEndpointsError };
    }
    
    if (!response.ok) {
      const errorMsg = `Clinic sync failed: ${response.status} - ${responseText.substring(0, 200)}`;
      log("error", errorMsg);
      return { success: false, mappings: new Map(), error: errorMsg };
    }
    
    // Parse the response
    let data: ClinicSyncResponse;
    try {
      data = JSON.parse(responseText);
    } catch {
      log("warn", "Clinic sync endpoint returned non-JSON response");
      return { success: false, mappings: new Map(), error: "Invalid JSON response" };
    }
    
    // Store mappings
    const mappings = new Map<string, string>();
    if (data.clinics && Array.isArray(data.clinics)) {
      for (const mapping of data.clinics) {
        if (mapping.externalId && mapping.clinicId) {
          mappings.set(mapping.externalId, mapping.clinicId);
          clinicIdMapping.set(mapping.externalId, mapping.clinicId);
        }
      }
    }
    
    clinicEndpointsAvailable = true;
    clinicEndpointsError = null;
    
    return { success: true, mappings };
    
  } catch (error: any) {
    const errorMsg = error.message || "Network error during clinic sync";
    log("error", `Clinic batch sync failed: ${errorMsg}`);
    return { success: false, mappings: new Map(), error: errorMsg };
  }
}

const CLINIC_BATCH_SIZE = 50; // Send 50 clinics at a time

/**
 * Sync clinics to DentalLeadGenius using the new /api/external/clinics/sync endpoint
 * Processes in batches to avoid request size limits
 * Returns mapping of externalId -> DLG clinicId
 */
export async function syncClinicsToDLG(clinics: OutgoingClinicPayload[]): Promise<{
  success: boolean;
  mappings: Map<string, string>;
  syncedCount: number;
  error?: string;
}> {
  const baseUrl = getBaseUrl();
  const apiKey = getSyncApiKey();
  
  if (!baseUrl || !apiKey) {
    log("warn", "Cannot sync clinics - sync not configured");
    return { success: false, mappings: new Map(), syncedCount: 0, error: "Sync not configured" };
  }
  
  if (clinics.length === 0) {
    log("info", "No clinics to sync");
    return { success: true, mappings: new Map(), syncedCount: 0 };
  }
  
  log("info", `Syncing ${clinics.length} clinics to DentalLeadGenius in batches of ${CLINIC_BATCH_SIZE}`);
  
  const allMappings = new Map<string, string>();
  let totalSynced = 0;
  let lastError: string | undefined;
  
  // Process in batches
  for (let i = 0; i < clinics.length; i += CLINIC_BATCH_SIZE) {
    const batch = clinics.slice(i, i + CLINIC_BATCH_SIZE);
    const batchNum = Math.floor(i / CLINIC_BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(clinics.length / CLINIC_BATCH_SIZE);
    
    log("info", `Syncing clinic batch ${batchNum}/${totalBatches} (${batch.length} clinics)`);
    
    const result = await syncClinicBatchToDLG(batch, baseUrl, apiKey);
    
    if (result.success) {
      result.mappings.forEach((value, key) => {
        allMappings.set(key, value);
      });
      totalSynced += result.mappings.size;
    } else {
      lastError = result.error;
      // Don't break on error - continue with remaining batches
      log("warn", `Batch ${batchNum} failed: ${result.error}`);
    }
  }
  
  const success = totalSynced > 0 && !lastError;
  log(success ? "info" : "warn", `Clinic sync completed - ${totalSynced}/${clinics.length} clinics synced`);
  
  return { 
    success: totalSynced === clinics.length, 
    mappings: allMappings, 
    syncedCount: totalSynced,
    error: lastError,
  };
}

/**
 * Get DLG clinic ID for a lead (from our mapping)
 */
export function getDLGClinicIdForLead(lead: Lead): string | null {
  const key = getClinicMappingKey(lead);
  return clinicIdMapping.get(key) || null;
}

/**
 * Sync leads with clinic pre-sync
 * First syncs unique clinics, then syncs leads with clinicId attached
 */
export async function syncLeadsWithClinics(leads: Lead[]): Promise<{
  clinicSync: { success: boolean; syncedCount: number; error?: string };
  leadSync: BulkSyncResult;
}> {
  log("info", `Starting leads sync with clinic pre-sync for ${leads.length} leads`);
  
  // Step 1: Extract and sync unique clinics
  const uniqueClinics = extractUniqueClinicsFromLeads(leads);
  const clinicResult = await syncClinicsToDLG(uniqueClinics);
  
  if (!clinicResult.success) {
    log("warn", `Clinic sync failed, proceeding with lead sync without clinic mapping: ${clinicResult.error}`);
  } else {
    log("info", `Clinic sync complete: ${clinicResult.syncedCount} clinics synced`);
  }
  
  // Step 2: Sync leads (now they'll have clinicId attached via getDLGClinicIdForLead)
  const leadResult = await bulkSyncLeadsToDLG(leads);
  
  return {
    clinicSync: {
      success: clinicResult.success,
      syncedCount: clinicResult.syncedCount,
      error: clinicResult.error,
    },
    leadSync: leadResult,
  };
}

/**
 * Get clinic cache status for diagnostics
 */
export function getClinicCacheStatus(): { 
  size: number; 
  cities: string[];
  endpointsAvailable: boolean | null;
  endpointsError: string | null;
  endpointsLastChecked: string | null;
} {
  return {
    size: clinicCache.size,
    cities: Array.from(clinicCache.keys()),
    endpointsAvailable: clinicEndpointsAvailable,
    endpointsError: clinicEndpointsError,
    endpointsLastChecked: clinicEndpointsLastChecked?.toISOString() || null,
  };
}

/**
 * Test clinic endpoints and update availability status
 * Used by API to provide diagnostic information
 * Tests the POST /api/external/clinics/sync endpoint directly
 */
export async function testClinicEndpoints(): Promise<{
  available: boolean;
  error: string | null;
  testedAt: string;
}> {
  // Reset status before testing
  clinicEndpointsAvailable = null;
  clinicEndpointsError = null;
  
  const baseUrl = getBaseUrl();
  const apiKey = getSyncApiKey();
  
  if (!baseUrl || !apiKey) {
    clinicEndpointsAvailable = false;
    clinicEndpointsError = "Sync not configured";
    return {
      available: false,
      error: clinicEndpointsError,
      testedAt: new Date().toISOString(),
    };
  }
  
  try {
    // Test the actual POST /api/external/clinics/sync endpoint with an empty array
    const testUrl = `${baseUrl}/api/external/clinics/sync`;
    log("info", `Testing clinic sync endpoint: ${testUrl}`);
    
    const response = await fetch(testUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ clinics: [] }), // Empty array to test endpoint availability
    });
    
    clinicEndpointsLastChecked = new Date();
    
    const responseText = await response.text();
    
    // Check if we got HTML back (endpoint doesn't exist)
    if (isHtmlResponseText(responseText)) {
      clinicEndpointsAvailable = false;
      clinicEndpointsError = `Clinic sync endpoint returned HTML at ${testUrl} - endpoint not available`;
      log("warn", clinicEndpointsError);
    } else {
      clinicEndpointsAvailable = true;
      clinicEndpointsError = null;
      log("info", `Clinic sync endpoint is available at ${testUrl}`);
    }
  } catch (error: any) {
    clinicEndpointsAvailable = false;
    clinicEndpointsError = `Failed to test clinic endpoint: ${error.message}`;
    log("error", clinicEndpointsError);
  }
  
  return {
    available: clinicEndpointsAvailable === true,
    error: clinicEndpointsError,
    testedAt: new Date().toISOString(),
  };
}

/**
 * Sync a single lead to DentalLeadGenius
 * Updates the lead's sync status in storage
 * Automatically creates/maps clinic based on city/state
 */
export async function syncLeadToDLG(lead: Lead, updateStatus: boolean = true): Promise<SyncResult> {
  const syncUrl = getSyncUrl();
  const apiKey = getSyncApiKey();
  
  if (!syncUrl || !apiKey) {
    return { success: false, leadId: lead.id, error: "DentalLeadGenius sync not configured" };
  }

  log("info", `Starting single lead sync`, { leadId: lead.id, clinicName: lead.clinicName });
  
  const payload = prepareLeadPayload(lead);
  
  // Try to find or create a clinic for this lead's city/state
  if (lead.city) {
    const clinicId = await findOrCreateClinic(lead.city, lead.state || null);
    if (clinicId) {
      payload.clinicId = clinicId;
      log("info", `Attached clinic to lead`, { leadId: lead.id, clinicId });
    }
  }
  
  // DLG API expects leads wrapped in a 'leads' array
  const { response, error, retriesUsed } = await fetchWithRetry(
    syncUrl,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ leads: [payload] }),
    },
    `sync-lead-${lead.id}`
  );
  
  if (error || !response) {
    log("error", `Lead sync failed after ${retriesUsed + 1} attempts`, { leadId: lead.id, error });
    
    if (updateStatus) {
      await storage.updateLeadSyncStatus(lead.id, "failed", error || "Unknown error");
    }
    
    return { success: false, leadId: lead.id, error: error || "Unknown error", retriesUsed };
  }
  
  if (!response.ok) {
    const errorText = await response.text();
    const errorMsg = `Sync failed: ${response.status} - ${errorText.substring(0, 200)}`;
    log("error", `Lead sync failed with status ${response.status}`, { leadId: lead.id, errorText: errorText.substring(0, 200) });
    
    if (updateStatus) {
      await storage.updateLeadSyncStatus(lead.id, "failed", errorMsg);
    }
    
    return { success: false, leadId: lead.id, error: errorMsg, retriesUsed };
  }

  // Success - update lead status
  if (updateStatus) {
    await storage.updateLeadSyncStatus(lead.id, "synced", null);
  }

  try {
    const result = await response.json();
    log("info", `Lead sync successful`, { 
      leadId: lead.id, 
      importedCount: result.importedCount || 0,
      updatedCount: result.updatedCount || 0,
      retriesUsed 
    });
    
    return {
      success: true,
      leadId: lead.id,
      importedCount: result.importedCount || (result.isNew ? 1 : 0),
      updatedCount: result.updatedCount || (result.isNew ? 0 : 1),
      retriesUsed,
    };
  } catch {
    log("info", `Lead sync successful (no JSON response)`, { leadId: lead.id, retriesUsed });
    return { success: true, leadId: lead.id, importedCount: 1, updatedCount: 0, retriesUsed };
  }
}

/**
 * Sync leads one by one (fallback when bulk fails)
 * Tracks individual lead success/failure
 * Defers status updates until after all attempts complete to preserve pending state during retries
 */
async function syncLeadsIndividually(leads: Lead[]): Promise<BulkSyncResult> {
  log("info", `Starting individual lead sync (fallback mode)`, { leadCount: leads.length });
  
  let importedCount = 0;
  let updatedCount = 0;
  let failedCount = 0;
  let lastError: string | undefined;
  let authFailed = false;
  const syncedLeadIds: number[] = [];
  const failedLeadIds: number[] = [];
  
  // Track results without updating status - defer all updates to the end
  interface LeadResult {
    id: number;
    success: boolean;
    error?: string;
    importedCount: number;
    updatedCount: number;
  }
  const results: LeadResult[] = [];
  
  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i];
    
    // If auth already failed, skip remaining leads but don't update status yet
    if (authFailed) {
      failedCount++;
      failedLeadIds.push(lead.id);
      results.push({ id: lead.id, success: false, error: "Authentication failed - sync aborted", importedCount: 0, updatedCount: 0 });
      continue;
    }
    
    // Sync without updating status (defer to end)
    const result = await syncLeadToDLG(lead, false);
    
    if (result.success) {
      importedCount += result.importedCount || 0;
      updatedCount += result.updatedCount || 0;
      syncedLeadIds.push(lead.id);
      results.push({ id: lead.id, success: true, importedCount: result.importedCount || 0, updatedCount: result.updatedCount || 0 });
    } else {
      failedCount++;
      failedLeadIds.push(lead.id);
      lastError = result.error;
      results.push({ id: lead.id, success: false, error: result.error, importedCount: 0, updatedCount: 0 });
      
      // Mark auth failure but continue counting remaining as failed
      if (result.error?.includes("Invalid API key") || result.error?.includes("401")) {
        authFailed = true;
        log("error", `Auth failed - remaining ${leads.length - i - 1} leads will be skipped`);
      }
    }
  }
  
  // Now batch-update all statuses at once after all retries are exhausted
  for (const result of results) {
    if (result.success) {
      await storage.updateLeadSyncStatus(result.id, "synced", null);
    } else {
      await storage.updateLeadSyncStatus(result.id, "failed", result.error || "Unknown error");
    }
  }
  
  const success = failedCount === 0;
  log(success ? "info" : "warn", `Individual sync completed`, { 
    importedCount, 
    updatedCount, 
    failedCount,
    syncedLeadIds,
    failedLeadIds
  });
  
  return {
    success,
    importedCount,
    updatedCount,
    failedCount,
    syncedLeadIds,
    failedLeadIds,
    error: success ? undefined : lastError,
  };
}

function isHtmlResponse(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  return trimmed.startsWith("<!doctype") || trimmed.startsWith("<html");
}

/**
 * Bulk sync leads to DentalLeadGenius
 * Falls back to individual sync if bulk endpoint unavailable
 */
export async function bulkSyncLeadsToDLG(leads: Lead[]): Promise<BulkSyncResult> {
  const syncUrl = getSyncUrl();
  const apiKey = getSyncApiKey();
  
  if (!syncUrl || !apiKey) {
    // Mark all as failed
    const failedIds = leads.map(l => l.id);
    await storage.bulkUpdateSyncStatus(failedIds, "failed", "DentalLeadGenius sync not configured");
    
    return { 
      success: false, 
      importedCount: 0, 
      updatedCount: 0, 
      failedCount: leads.length,
      syncedLeadIds: [],
      failedLeadIds: failedIds,
      error: "DentalLeadGenius sync not configured" 
    };
  }

  if (leads.length === 0) {
    log("info", "Bulk sync called with empty leads array");
    return { success: true, importedCount: 0, updatedCount: 0, failedCount: 0, syncedLeadIds: [], failedLeadIds: [] };
  }

  log("info", `Starting bulk sync`, { leadCount: leads.length });
  
  // First, try the bulk endpoint with retry/backoff
  const bulkUrl = syncUrl.replace("/import", "/bulk-import");
  const payload = leads.map(prepareLeadPayload);
  
  const { response, error, retriesUsed } = await fetchWithRetry(
    bulkUrl,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ leads: payload }),
    },
    "bulk-sync"
  );
  
  // Auth error - fall back to individual sync
  if (error?.includes("Invalid API key")) {
    log("warn", `Bulk endpoint auth failed, trying individual sync`, { retriesUsed });
    return await syncLeadsIndividually(leads);
  }
  
  // Network/retry exhausted error - fall back to individual sync
  if (error || !response) {
    log("warn", `Bulk sync failed after ${retriesUsed + 1} attempts, falling back to individual sync`, { error });
    return await syncLeadsIndividually(leads);
  }
  
  // Check if we got HTML back (endpoint doesn't exist, SPA catch-all)
  const responseText = await response.text();
  
  if (isHtmlResponse(responseText)) {
    log("warn", `Bulk endpoint returned HTML (endpoint likely doesn't exist), falling back to individual sync`);
    return await syncLeadsIndividually(leads);
  }
  
  if (!response.ok) {
    log("warn", `Bulk sync failed with status ${response.status}, falling back to individual sync`);
    return await syncLeadsIndividually(leads);
  }
  
  // Bulk sync successful - mark all leads as synced
  const syncedIds = leads.map(l => l.id);
  await storage.bulkUpdateSyncStatus(syncedIds, "synced", null);
  
  // Try to parse JSON response
  try {
    const result = JSON.parse(responseText);
    log("info", `Bulk sync successful`, { 
      leadCount: leads.length,
      importedCount: result.importedCount || 0,
      updatedCount: result.updatedCount || 0,
      failedCount: result.failedCount || 0,
      retriesUsed,
    });
    
    return {
      success: true,
      importedCount: result.importedCount || 0,
      updatedCount: result.updatedCount || 0,
      failedCount: result.failedCount || 0,
      syncedLeadIds: syncedIds,
      failedLeadIds: [],
      retriesUsed,
    };
  } catch {
    log("info", `Bulk sync successful (no JSON response)`, { leadCount: leads.length, retriesUsed });
    return { 
      success: true, 
      importedCount: leads.length, 
      updatedCount: 0, 
      failedCount: 0,
      syncedLeadIds: syncedIds,
      failedLeadIds: [],
      retriesUsed,
    };
  }
}

export function getSyncStatus(): { configured: boolean; url: string | null } {
  return {
    configured: isSyncConfigured(),
    url: getSyncUrl() || null,
  };
}

/**
 * Sync leads after import (fire-and-forget background sync)
 * Returns result for callers who need to know the outcome
 */
export async function syncLeadsAfterImport(leads: Lead[]): Promise<BulkSyncResult | null> {
  if (!isSyncConfigured() || leads.length === 0) {
    return null;
  }
  
  log("info", `Background sync triggered after import`, { leadCount: leads.length });
  
  const result = await bulkSyncLeadsToDLG(leads);
  
  // Determine actual success: all leads must sync successfully
  const syncedCount = result.syncedLeadIds.length;
  const failedCount = result.failedLeadIds.length;
  const actualSuccess = syncedCount > 0 && failedCount === 0;
  
  // Update global sync state
  await storage.updateSyncState({
    lastSyncAt: new Date(),
    lastSyncError: actualSuccess ? null : (result.error || "Some leads failed to sync"),
    totalSyncAttempts: 1,
    lastSuccessfulSyncAt: actualSuccess ? new Date() : null,
  });
  
  if (actualSuccess) {
    log("info", `Background sync completed`, { 
      importedCount: result.importedCount,
      updatedCount: result.updatedCount,
      syncedCount,
    });
  } else {
    log("error", `Background sync failed`, { 
      error: result.error, 
      syncedCount,
      failedCount 
    });
  }
  
  return result;
}

/**
 * Run a manual sync batch for unsynced leads
 * Returns detailed results for admin visibility
 */
export async function runManualSync(batchSize: number = DEFAULT_BATCH_SIZE): Promise<RunSyncResult> {
  if (!isSyncConfigured()) {
    return {
      success: false,
      syncedCount: 0,
      failedCount: 0,
      skippedCount: 0,
      message: "Sync not configured. Please set DLG_IMPORT_URL and DLG_IMPORT_API_KEY.",
    };
  }
  
  log("info", `Starting manual sync run`, { batchSize });
  
  // Get unsynced leads (pending or failed)
  const unsyncedLeads = await storage.getUnsyncedLeads(batchSize);
  
  if (unsyncedLeads.length === 0) {
    log("info", `No unsynced leads found`);
    return {
      success: true,
      syncedCount: 0,
      failedCount: 0,
      skippedCount: 0,
      message: "No leads pending sync.",
    };
  }
  
  log("info", `Found ${unsyncedLeads.length} unsynced leads`, { 
    leadIds: unsyncedLeads.map(l => l.id) 
  });
  
  const result = await bulkSyncLeadsToDLG(unsyncedLeads);
  
  const syncedCount = result.syncedLeadIds.length;
  const failedCount = result.failedLeadIds.length;
  
  // Determine actual success: we're successful only if at least one lead was synced
  // If ALL leads failed, this is a failure even if bulkSync returned success for the operation
  const hasAnySuccess = syncedCount > 0;
  const allFailed = failedCount === unsyncedLeads.length && syncedCount === 0;
  const actualSuccess = hasAnySuccess && !allFailed;
  
  // Update global sync state
  await storage.updateSyncState({
    lastSyncAt: new Date(),
    lastSyncError: actualSuccess ? null : (result.error || "All leads failed to sync"),
    totalSyncAttempts: 1,
    lastSuccessfulSyncAt: actualSuccess ? new Date() : null,
  });
  
  log(actualSuccess ? "info" : "error", `Manual sync completed`, { 
    syncedCount, 
    failedCount, 
    success: actualSuccess,
    error: result.error 
  });
  
  // Build message based on actual results
  let message: string;
  if (actualSuccess && failedCount === 0) {
    message = `Successfully synced ${syncedCount} leads to DentalLeadGenius.`;
  } else if (actualSuccess && failedCount > 0) {
    message = `Partially synced: ${syncedCount} succeeded, ${failedCount} failed. ${result.error || ""}`;
  } else {
    message = `Sync failed: All ${failedCount} leads failed to sync. ${result.error || "Check API key and connection."}`;
  }
  
  return {
    success: actualSuccess,
    syncedCount,
    failedCount,
    skippedCount: 0,
    message,
    details: {
      syncedLeadIds: result.syncedLeadIds,
      failedLeadIds: result.failedLeadIds,
    },
  };
}

/**
 * Test sync connection to DentalLeadGenius
 */
export async function testSyncConnection(): Promise<{
  success: boolean;
  statusCode?: number;
  message: string;
  diagnosis?: string;
  fix?: string;
}> {
  const syncUrl = getSyncUrl();
  const apiKey = getSyncApiKey();
  
  if (!syncUrl || !apiKey) {
    return {
      success: false,
      message: "Sync not configured",
      diagnosis: "Missing required environment variables",
      fix: "Set DLG_IMPORT_URL and DLG_IMPORT_API_KEY",
    };
  }
  
  try {
    const testPayload = {
      name: "__SYNC_TEST__",
      city: "Test",
      googleMapsUrl: "https://test.sync.check",
      source: "Sync Test",
      status: "new",
    };
    
    const response = await fetch(syncUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify(testPayload),
    });
    
    if (response.status === 401) {
      return {
        success: false,
        statusCode: 401,
        message: "Authentication failed",
        diagnosis: "API key is invalid or mismatched",
        fix: "Ensure DLG_IMPORT_API_KEY matches IMPORT_API_KEY on DentalLeadGenius",
      };
    }
    
    if (response.status === 404) {
      return {
        success: false,
        statusCode: 404,
        message: "Endpoint not found",
        diagnosis: "The import endpoint does not exist on DentalLeadGenius",
        fix: "Verify DLG_IMPORT_URL is correct",
      };
    }
    
    if (response.ok) {
      return {
        success: true,
        statusCode: response.status,
        message: "Connection successful! Sync is working correctly.",
      };
    }
    
    return {
      success: false,
      statusCode: response.status,
      message: `Unexpected response: ${response.status}`,
      diagnosis: "Server returned an error",
    };
  } catch (error: any) {
    return {
      success: false,
      message: `Network error: ${error.message}`,
      diagnosis: "Unable to reach DentalLeadGenius server",
      fix: "Verify the DLG_IMPORT_URL is correct and the server is running",
    };
  }
}

/**
 * Initialize clinics from monitored cities
 * Creates clinics in DentalLeadGenius for each monitored city if they don't exist
 */
export async function initializeClinicsFromMonitoredCities(): Promise<{
  success: boolean;
  clinicsCreated: number;
  clinicsExisting: number;
  errors: string[];
}> {
  if (!isSyncConfigured()) {
    return {
      success: false,
      clinicsCreated: 0,
      clinicsExisting: 0,
      errors: ["Sync not configured"],
    };
  }
  
  log("info", "Initializing clinics from monitored cities");
  
  const monitoredCities = await storage.getMonitoredCities();
  let clinicsCreated = 0;
  let clinicsExisting = 0;
  const errors: string[] = [];
  
  // First, fetch all existing clinics to populate cache
  await fetchAllClinics();
  
  for (const city of monitoredCities) {
    if (city.isActive !== "true") continue;
    
    try {
      const cacheKey = getClinicCacheKey(city.cityName, null);
      
      if (clinicCache.has(cacheKey)) {
        clinicsExisting++;
        log("info", `Clinic already exists for ${city.cityName}`);
        continue;
      }
      
      const clinicId = await findOrCreateClinic(city.cityName, null);
      if (clinicId) {
        clinicsCreated++;
        log("info", `Created/found clinic for ${city.cityName}`, { clinicId });
      } else {
        errors.push(`Failed to create clinic for ${city.cityName}`);
      }
    } catch (error: any) {
      errors.push(`Error for ${city.cityName}: ${error.message}`);
    }
  }
  
  log("info", `Clinic initialization complete`, { 
    clinicsCreated, 
    clinicsExisting, 
    errors: errors.length 
  });
  
  return {
    success: errors.length === 0,
    clinicsCreated,
    clinicsExisting,
    errors,
  };
}

/**
 * Get full sync statistics including clinic info and endpoint status
 */
export async function getFullSyncStats(): Promise<{
  configured: boolean;
  clinicCacheSize: number;
  clinicCities: string[];
  clinicEndpoints: {
    available: boolean | null;
    error: string | null;
    lastChecked: string | null;
  };
  totalLeads: number;
  syncedLeads: number;
  pendingLeads: number;
  failedLeads: number;
}> {
  const allLeads = await storage.getAllLeads();
  const cacheStatus = getClinicCacheStatus();
  
  return {
    configured: isSyncConfigured(),
    clinicCacheSize: cacheStatus.size,
    clinicCities: cacheStatus.cities,
    clinicEndpoints: {
      available: cacheStatus.endpointsAvailable,
      error: cacheStatus.endpointsError,
      lastChecked: cacheStatus.endpointsLastChecked,
    },
    totalLeads: allLeads.length,
    syncedLeads: allLeads.filter((l: Lead) => l.syncStatus === "synced").length,
    pendingLeads: allLeads.filter((l: Lead) => l.syncStatus === "pending").length,
    failedLeads: allLeads.filter((l: Lead) => l.syncStatus === "failed").length,
  };
}
