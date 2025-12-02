import type { Lead } from "@shared/schema";

const DLG_IMPORT_URL = process.env.DLG_IMPORT_URL;
const DLG_IMPORT_API_KEY = process.env.DLG_IMPORT_API_KEY;

const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1000;

export interface SyncResult {
  success: boolean;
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
  error?: string;
  retriesUsed?: number;
}

interface DLGLeadPayload {
  clinicName: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  city: string | null;
  country: string | null;
  address: string | null;
  googleMapsUrl: string | null;
  rating: number | null;
  notes: string | null;
  status: string;
  source: string;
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
  const statusMap: Record<string, string> = {
    new: "New",
    contacted: "Contacted",
    qualified: "Qualified",
    not_interested: "NotInterested",
  };
  return statusMap[status || "new"] || "New";
}

function prepareLeadPayload(lead: Lead): DLGLeadPayload {
  return {
    clinicName: lead.clinicName,
    contactPerson: lead.contactPerson || null,
    phone: lead.phone || null,
    email: lead.email || null,
    website: lead.website || null,
    city: lead.city || null,
    country: lead.country || null,
    address: lead.address || null,
    googleMapsUrl: lead.googleMapsUrl || null,
    rating: lead.rating || null,
    notes: lead.notes || null,
    status: mapLeadStatusForDLG(lead.status),
    source: lead.source || "Dental Maps Lead Helper",
  };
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
  return !!(DLG_IMPORT_URL && DLG_IMPORT_API_KEY);
}

export async function syncLeadToDLG(lead: Lead): Promise<SyncResult> {
  if (!DLG_IMPORT_URL || !DLG_IMPORT_API_KEY) {
    return { success: false, error: "DentalLeadGenius sync not configured" };
  }

  log("info", `Starting single lead sync`, { leadId: lead.id, clinicName: lead.clinicName });
  
  const payload = prepareLeadPayload(lead);
  
  const { response, error, retriesUsed } = await fetchWithRetry(
    DLG_IMPORT_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${DLG_IMPORT_API_KEY}`,
      },
      body: JSON.stringify(payload),
    },
    `sync-lead-${lead.id}`
  );
  
  if (error || !response) {
    log("error", `Lead sync failed after ${retriesUsed + 1} attempts`, { leadId: lead.id, error });
    return { success: false, error: error || "Unknown error", retriesUsed };
  }
  
  if (!response.ok) {
    const errorText = await response.text();
    log("error", `Lead sync failed with status ${response.status}`, { leadId: lead.id, errorText });
    return { success: false, error: `Sync failed: ${response.status} - ${errorText}`, retriesUsed };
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
      importedCount: result.importedCount || (result.isNew ? 1 : 0),
      updatedCount: result.updatedCount || (result.isNew ? 0 : 1),
      retriesUsed,
    };
  } catch {
    log("info", `Lead sync successful (no JSON response)`, { leadId: lead.id, retriesUsed });
    return { success: true, importedCount: 1, updatedCount: 0, retriesUsed };
  }
}

async function syncLeadsIndividually(leads: Lead[]): Promise<BulkSyncResult> {
  log("info", `Starting individual lead sync (fallback mode)`, { leadCount: leads.length });
  
  let importedCount = 0;
  let updatedCount = 0;
  let failedCount = 0;
  let lastError: string | undefined;
  let authFailed = false;
  
  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i];
    
    // If auth already failed, count remaining as failed without attempting
    if (authFailed) {
      failedCount++;
      continue;
    }
    
    const result = await syncLeadToDLG(lead);
    if (result.success) {
      importedCount += result.importedCount || 0;
      updatedCount += result.updatedCount || 0;
    } else {
      failedCount++;
      lastError = result.error;
      // Mark auth failure but continue counting remaining as failed
      if (result.error?.includes("Invalid API key") || result.error?.includes("401")) {
        authFailed = true;
        log("error", `Auth failed - remaining ${leads.length - i - 1} leads will be counted as failed`);
      }
    }
  }
  
  const success = failedCount === 0;
  log(success ? "info" : "warn", `Individual sync completed`, { importedCount, updatedCount, failedCount });
  
  return {
    success,
    importedCount,
    updatedCount,
    failedCount,
    error: success ? undefined : lastError,
  };
}

function isHtmlResponse(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  return trimmed.startsWith("<!doctype") || trimmed.startsWith("<html");
}

export async function bulkSyncLeadsToDLG(leads: Lead[]): Promise<BulkSyncResult> {
  if (!DLG_IMPORT_URL || !DLG_IMPORT_API_KEY) {
    return { 
      success: false, 
      importedCount: 0, 
      updatedCount: 0, 
      failedCount: leads.length,
      error: "DentalLeadGenius sync not configured" 
    };
  }

  if (leads.length === 0) {
    log("info", "Bulk sync called with empty leads array");
    return { success: true, importedCount: 0, updatedCount: 0, failedCount: 0 };
  }

  log("info", `Starting bulk sync`, { leadCount: leads.length });
  
  // First, try the bulk endpoint with retry/backoff
  const bulkUrl = DLG_IMPORT_URL.replace("/import", "/bulk-import");
  const payload = leads.map(prepareLeadPayload);
  
  const { response, error, retriesUsed } = await fetchWithRetry(
    bulkUrl,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${DLG_IMPORT_API_KEY}`,
      },
      body: JSON.stringify({ leads: payload }),
    },
    "bulk-sync"
  );
  
  // Auth error - fall back to individual sync (might have different auth)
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
      retriesUsed,
    };
  } catch {
    log("info", `Bulk sync successful (no JSON response)`, { leadCount: leads.length, retriesUsed });
    return { 
      success: true, 
      importedCount: leads.length, 
      updatedCount: 0, 
      failedCount: 0,
      retriesUsed,
    };
  }
}

export function getSyncStatus(): { configured: boolean; url: string | null } {
  return {
    configured: isSyncConfigured(),
    url: DLG_IMPORT_URL || null,
  };
}

export async function syncLeadsAfterImport(leads: Lead[]): Promise<void> {
  if (!isSyncConfigured() || leads.length === 0) {
    return;
  }
  
  log("info", `Background sync triggered after import`, { leadCount: leads.length });
  
  const result = await bulkSyncLeadsToDLG(leads);
  
  if (result.success) {
    log("info", `Background sync completed`, { 
      importedCount: result.importedCount,
      updatedCount: result.updatedCount,
    });
  } else {
    log("error", `Background sync failed`, { error: result.error });
  }
}
