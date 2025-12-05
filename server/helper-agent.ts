/**
 * HELPER AGENT - Autonomous Lead Collection System for DentalLeadGenius
 * 
 * PURPOSE:
 * - Collect up to 2,000 high-quality dental clinic leads daily from USA only
 * - Clean, validate, and deduplicate all leads
 * - Automatically forward valid leads to GENIUS via import API
 * - Operate fully autonomously with 10-minute collection cycles
 * 
 * LEGAL & ETHICAL:
 * - Only collects PUBLIC business contact data from Google Places API
 * - Respects rate limits and fair-use policies
 * - Never sends marketing emails (only forwards to GENIUS)
 * - Complies with CAN-SPAM and privacy laws
 */

import { storage } from "./storage";
import { recordHelperActivity } from "./daily-performance";
import * as fs from "fs";
import * as path from "path";

// ============================================
// CONFIGURATION
// ============================================

export const HELPER_CONFIG = {
  DAILY_LEAD_TARGET: 2000,
  RUN_INTERVAL_MINUTES: 10,
  CITIES_PER_RUN: 5,
  MAX_CITIES_PER_DAY: 100,
  BATCH_SIZE: 50,
  DELAY_BETWEEN_CITIES_MS: 3000,
  DELAY_BETWEEN_PLACES_MS: 500,
  REQUEST_TIMEOUT_MS: 10000,
};

// 100 Major USA Cities for Lead Collection
export const USA_CITY_LIST: Array<{ city: string; state: string; priority: boolean }> = [
  // Tier 1 - Major Metros (High Priority)
  { city: "New York", state: "NY", priority: true },
  { city: "Los Angeles", state: "CA", priority: true },
  { city: "Chicago", state: "IL", priority: true },
  { city: "Houston", state: "TX", priority: true },
  { city: "Phoenix", state: "AZ", priority: true },
  { city: "Philadelphia", state: "PA", priority: true },
  { city: "San Antonio", state: "TX", priority: true },
  { city: "San Diego", state: "CA", priority: true },
  { city: "Dallas", state: "TX", priority: true },
  { city: "San Jose", state: "CA", priority: true },
  
  // Tier 2 - Large Cities
  { city: "Austin", state: "TX", priority: true },
  { city: "Jacksonville", state: "FL", priority: true },
  { city: "Fort Worth", state: "TX", priority: false },
  { city: "Columbus", state: "OH", priority: false },
  { city: "Charlotte", state: "NC", priority: false },
  { city: "San Francisco", state: "CA", priority: true },
  { city: "Indianapolis", state: "IN", priority: false },
  { city: "Seattle", state: "WA", priority: true },
  { city: "Denver", state: "CO", priority: true },
  { city: "Washington", state: "DC", priority: true },
  
  // Tier 3 - Mid-Size Cities
  { city: "Boston", state: "MA", priority: true },
  { city: "Nashville", state: "TN", priority: false },
  { city: "El Paso", state: "TX", priority: false },
  { city: "Detroit", state: "MI", priority: false },
  { city: "Oklahoma City", state: "OK", priority: false },
  { city: "Portland", state: "OR", priority: false },
  { city: "Las Vegas", state: "NV", priority: true },
  { city: "Memphis", state: "TN", priority: false },
  { city: "Louisville", state: "KY", priority: false },
  { city: "Baltimore", state: "MD", priority: false },
  
  // Tier 4 - Growing Cities
  { city: "Milwaukee", state: "WI", priority: false },
  { city: "Albuquerque", state: "NM", priority: false },
  { city: "Tucson", state: "AZ", priority: false },
  { city: "Fresno", state: "CA", priority: false },
  { city: "Sacramento", state: "CA", priority: false },
  { city: "Mesa", state: "AZ", priority: false },
  { city: "Kansas City", state: "MO", priority: false },
  { city: "Atlanta", state: "GA", priority: true },
  { city: "Omaha", state: "NE", priority: false },
  { city: "Colorado Springs", state: "CO", priority: false },
  
  // Tier 5 - Regional Hubs
  { city: "Raleigh", state: "NC", priority: false },
  { city: "Miami", state: "FL", priority: true },
  { city: "Long Beach", state: "CA", priority: false },
  { city: "Virginia Beach", state: "VA", priority: false },
  { city: "Oakland", state: "CA", priority: false },
  { city: "Minneapolis", state: "MN", priority: false },
  { city: "Tulsa", state: "OK", priority: false },
  { city: "Tampa", state: "FL", priority: false },
  { city: "Arlington", state: "TX", priority: false },
  { city: "New Orleans", state: "LA", priority: false },
  
  // Tier 6 - Additional Coverage
  { city: "Wichita", state: "KS", priority: false },
  { city: "Cleveland", state: "OH", priority: false },
  { city: "Bakersfield", state: "CA", priority: false },
  { city: "Aurora", state: "CO", priority: false },
  { city: "Anaheim", state: "CA", priority: false },
  { city: "Honolulu", state: "HI", priority: false },
  { city: "Santa Ana", state: "CA", priority: false },
  { city: "Riverside", state: "CA", priority: false },
  { city: "Corpus Christi", state: "TX", priority: false },
  { city: "Lexington", state: "KY", priority: false },
  
  // Tier 7 - Suburban/Affluent Areas (High-Value Leads)
  { city: "Scottsdale", state: "AZ", priority: true },
  { city: "Irvine", state: "CA", priority: true },
  { city: "Plano", state: "TX", priority: true },
  { city: "Henderson", state: "NV", priority: false },
  { city: "Lincoln", state: "NE", priority: false },
  { city: "St. Paul", state: "MN", priority: false },
  { city: "Anchorage", state: "AK", priority: false },
  { city: "Durham", state: "NC", priority: false },
  { city: "Jersey City", state: "NJ", priority: false },
  { city: "Chandler", state: "AZ", priority: false },
  
  // Tier 8 - Regional Centers
  { city: "Buffalo", state: "NY", priority: false },
  { city: "Gilbert", state: "AZ", priority: false },
  { city: "Madison", state: "WI", priority: false },
  { city: "Reno", state: "NV", priority: false },
  { city: "Toledo", state: "OH", priority: false },
  { city: "Fort Wayne", state: "IN", priority: false },
  { city: "Lubbock", state: "TX", priority: false },
  { city: "St. Petersburg", state: "FL", priority: false },
  { city: "Laredo", state: "TX", priority: false },
  { city: "Irving", state: "TX", priority: false },
  
  // Tier 9 - Additional Markets
  { city: "Chesapeake", state: "VA", priority: false },
  { city: "Glendale", state: "AZ", priority: false },
  { city: "Garland", state: "TX", priority: false },
  { city: "Hialeah", state: "FL", priority: false },
  { city: "Baton Rouge", state: "LA", priority: false },
  { city: "Boise", state: "ID", priority: false },
  { city: "Richmond", state: "VA", priority: false },
  { city: "Spokane", state: "WA", priority: false },
  { city: "Des Moines", state: "IA", priority: false },
  { city: "Modesto", state: "CA", priority: false },
  
  // Tier 10 - Final Coverage
  { city: "Birmingham", state: "AL", priority: false },
  { city: "Rochester", state: "NY", priority: false },
  { city: "San Bernardino", state: "CA", priority: false },
  { city: "Oxnard", state: "CA", priority: false },
  { city: "Fayetteville", state: "NC", priority: false },
  { city: "Moreno Valley", state: "CA", priority: false },
  { city: "Fontana", state: "CA", priority: false },
  { city: "Salt Lake City", state: "UT", priority: true },
  { city: "Grand Rapids", state: "MI", priority: false },
  { city: "Huntsville", state: "AL", priority: false },
];

// ============================================
// TYPES
// ============================================

export interface CollectedLead {
  clinicName: string;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  city: string;
  state: string;
  country: string;
  rating: number | null;
  googlePlaceId: string;
  source: string;
}

export interface ValidationResult {
  isValid: boolean;
  reasons: string[];
}

export interface HelperDailyStats {
  date: string;
  leadsCollected: number;
  leadsValidated: number;
  leadsImported: number;
  duplicatesSkipped: number;
  invalidLeadsRemoved: number;
  citiesProcessed: number;
  errorsEncountered: number;
  topCities: Array<{ city: string; leads: number }>;
  geniusImportSuccess: number;
  geniusImportFailed: number;
  startedAt: string;
  lastRunAt: string | null;
}

interface HelperState {
  isRunning: boolean;
  schedulerActive: boolean;
  currentCityIndex: number;
  dailyStats: HelperDailyStats;
  retryQueue: CollectedLead[];
  lastDayReset: string;
}

// ============================================
// STATE MANAGEMENT
// ============================================

const STATE_FILE = path.join(process.cwd(), "data", "helper_agent_state.json");

let helperState: HelperState = {
  isRunning: false,
  schedulerActive: false,
  currentCityIndex: 0,
  dailyStats: createEmptyDailyStats(),
  retryQueue: [],
  lastDayReset: new Date().toISOString().split('T')[0],
};

let helperSchedulerInterval: NodeJS.Timeout | null = null;

function createEmptyDailyStats(): HelperDailyStats {
  return {
    date: new Date().toISOString().split('T')[0],
    leadsCollected: 0,
    leadsValidated: 0,
    leadsImported: 0,
    duplicatesSkipped: 0,
    invalidLeadsRemoved: 0,
    citiesProcessed: 0,
    errorsEncountered: 0,
    topCities: [],
    geniusImportSuccess: 0,
    geniusImportFailed: 0,
    startedAt: new Date().toISOString(),
    lastRunAt: null,
  };
}

function loadHelperState(): void {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = fs.readFileSync(STATE_FILE, "utf-8");
      const parsed = JSON.parse(data);
      helperState = { ...helperState, ...parsed };
      helperState.isRunning = false; // Reset running state on startup
      log(`Loaded HELPER state: ${helperState.dailyStats.leadsImported} leads imported today`);
    }
  } catch (error) {
    log(`Failed to load HELPER state: ${error}`, "warn");
  }
}

function saveHelperState(): void {
  try {
    const dir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(helperState, null, 2));
  } catch (error) {
    log(`Failed to save HELPER state: ${error}`, "warn");
  }
}

function resetDailyStatsIfNeeded(): void {
  const today = new Date().toISOString().split('T')[0];
  if (helperState.lastDayReset !== today) {
    log(`=== NEW DAY DETECTED - RESETTING DAILY COUNTERS ===`);
    
    // Log end-of-day summary before reset
    logDailySummary();
    
    helperState.dailyStats = createEmptyDailyStats();
    helperState.currentCityIndex = 0;
    helperState.lastDayReset = today;
    saveHelperState();
  }
}

// ============================================
// LOGGING
// ============================================

function log(message: string, level: "info" | "warn" | "error" = "info"): void {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [HELPER-AGENT] [${level.toUpperCase()}]`;
  
  if (level === "error") {
    console.error(`${prefix} ${message}`);
  } else if (level === "warn") {
    console.warn(`${prefix} ${message}`);
  } else {
    console.log(`${prefix} ${message}`);
  }
}

function logDailySummary(): void {
  const stats = helperState.dailyStats;
  
  log(`\n========================================`);
  log(`       HELPER AGENT DAILY SUMMARY       `);
  log(`========================================`);
  log(`Date: ${stats.date}`);
  log(`Leads Collected: ${stats.leadsCollected}`);
  log(`Leads Validated: ${stats.leadsValidated}`);
  log(`Leads Imported to GENIUS: ${stats.leadsImported}`);
  log(`Duplicates Skipped: ${stats.duplicatesSkipped}`);
  log(`Invalid Leads Removed: ${stats.invalidLeadsRemoved}`);
  log(`Cities Processed: ${stats.citiesProcessed}`);
  log(`Errors: ${stats.errorsEncountered}`);
  log(`GENIUS Import Success Rate: ${stats.geniusImportSuccess}/${stats.geniusImportSuccess + stats.geniusImportFailed}`);
  
  if (stats.topCities.length > 0) {
    log(`\nTop 5 Cities by Leads:`);
    stats.topCities.slice(0, 5).forEach((c, i) => {
      log(`  ${i + 1}. ${c.city}: ${c.leads} leads`);
    });
  }
  
  log(`========================================\n`);
}

// ============================================
// VALIDATION
// ============================================

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const REJECTED_EMAIL_PATTERNS = [
  /noreply/i, /no-reply/i, /donotreply/i, /unsubscribe/i,
  /bounce/i, /mailer-daemon/i, /postmaster/i,
  /@example\./i, /@test\./i, /@localhost/i,
  /sentry/i, /tracking/i, /analytics/i,
];

const VALID_TLDS = new Set([
  "com", "net", "org", "edu", "gov", "biz", "info", "pro",
  "io", "co", "me", "us", "dental", "dentist", "health", "clinic",
]);

export function validateEmail(email: string | null): ValidationResult {
  if (!email || email.trim() === '') {
    return { isValid: false, reasons: ["Email is empty"] };
  }
  
  const cleanEmail = email.trim().toLowerCase();
  const reasons: string[] = [];
  
  // Basic format check
  if (!EMAIL_REGEX.test(cleanEmail)) {
    reasons.push("Invalid email format");
  }
  
  // Check for rejected patterns
  for (const pattern of REJECTED_EMAIL_PATTERNS) {
    if (pattern.test(cleanEmail)) {
      reasons.push(`Matches rejected pattern: ${pattern}`);
      break;
    }
  }
  
  // Check TLD
  const parts = cleanEmail.split('.');
  const tld = parts[parts.length - 1];
  if (tld.length < 2 || tld.length > 10) {
    reasons.push("Invalid TLD length");
  }
  
  // Check for obviously fake emails
  if (cleanEmail.includes("@test.") || cleanEmail.includes("@example.")) {
    reasons.push("Test/example domain");
  }
  
  return { isValid: reasons.length === 0, reasons };
}

export function validatePhone(phone: string | null): ValidationResult {
  if (!phone || phone.trim() === '') {
    return { isValid: false, reasons: ["Phone is empty"] };
  }
  
  const cleaned = phone.replace(/\D/g, '');
  const reasons: string[] = [];
  
  // US phone should have 10 or 11 digits
  if (cleaned.length < 10 || cleaned.length > 11) {
    reasons.push("Invalid phone length");
  }
  
  // Check for obvious fake numbers
  if (/^(\d)\1{9}$/.test(cleaned)) {
    reasons.push("Repetitive digits (likely fake)");
  }
  
  if (cleaned.startsWith("555")) {
    reasons.push("555 prefix (fake number)");
  }
  
  return { isValid: reasons.length === 0, reasons };
}

export function formatPhoneUS(phone: string | null): string | null {
  if (!phone) return null;
  
  const cleaned = phone.replace(/\D/g, '');
  
  if (cleaned.length === 10) {
    return `+1-${cleaned.slice(0, 3)}-${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
  } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
    return `+1-${cleaned.slice(1, 4)}-${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
  }
  
  return phone; // Return original if can't format
}

export function validateLead(lead: CollectedLead): ValidationResult {
  const reasons: string[] = [];
  
  // Must have clinic name
  if (!lead.clinicName || lead.clinicName.trim() === '') {
    reasons.push("Missing clinic name");
  }
  
  // Must have at least email OR phone
  const hasValidEmail = lead.email && validateEmail(lead.email).isValid;
  const hasValidPhone = lead.phone && validatePhone(lead.phone).isValid;
  
  if (!hasValidEmail && !hasValidPhone) {
    reasons.push("Missing both valid email and phone");
  }
  
  // Check for garbage/test data
  const name = (lead.clinicName || '').toLowerCase();
  if (name.includes('test') || name.includes('demo') || name.includes('example')) {
    reasons.push("Test/demo data detected");
  }
  
  return { isValid: reasons.length === 0, reasons };
}

// ============================================
// GOOGLE PLACES API INTEGRATION
// ============================================

async function fetchDentalClinics(city: string, state: string): Promise<CollectedLead[]> {
  const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
  
  if (!GOOGLE_MAPS_API_KEY) {
    throw new Error("Google Maps API key not configured");
  }
  
  const leads: CollectedLead[] = [];
  const searchQueries = [
    `dentist in ${city}, ${state}`,
    `dental clinic in ${city}, ${state}`,
    `orthodontist in ${city}, ${state}`,
  ];
  
  for (const query of searchQueries) {
    try {
      const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${GOOGLE_MAPS_API_KEY}`;
      
      const response = await fetch(url, {
        signal: AbortSignal.timeout(HELPER_CONFIG.REQUEST_TIMEOUT_MS),
      });
      
      const data = await response.json();
      
      if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
        log(`Places API error for "${query}": ${data.status}`, "warn");
        continue;
      }
      
      if (data.results && data.results.length > 0) {
        for (const place of data.results) {
          // Fetch additional details
          const details = await fetchPlaceDetails(place.place_id);
          
          leads.push({
            clinicName: place.name,
            email: details.email,
            phone: details.phone ? formatPhoneUS(details.phone) : null,
            website: details.website,
            address: place.formatted_address || null,
            city,
            state,
            country: "USA",
            rating: place.rating || null,
            googlePlaceId: place.place_id,
            source: "google-places-api",
          });
          
          // Respectful delay between requests
          await sleep(HELPER_CONFIG.DELAY_BETWEEN_PLACES_MS);
        }
      }
      
      // Delay between search queries
      await sleep(1000);
      
    } catch (error: any) {
      log(`Error fetching clinics for "${query}": ${error.message}`, "error");
    }
  }
  
  return leads;
}

async function fetchPlaceDetails(placeId: string): Promise<{
  phone: string | null;
  website: string | null;
  email: string | null;
}> {
  const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
  
  if (!GOOGLE_MAPS_API_KEY) {
    return { phone: null, website: null, email: null };
  }
  
  try {
    const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=formatted_phone_number,website&key=${GOOGLE_MAPS_API_KEY}`;
    
    const response = await fetch(url, {
      signal: AbortSignal.timeout(HELPER_CONFIG.REQUEST_TIMEOUT_MS),
    });
    
    const data = await response.json();
    
    if (data.status === "OK" && data.result) {
      return {
        phone: data.result.formatted_phone_number || null,
        website: data.result.website || null,
        email: null, // Google doesn't provide emails, we extract from website later
      };
    }
  } catch (error) {
    // Silently fail for details
  }
  
  return { phone: null, website: null, email: null };
}

// ============================================
// DEDUPLICATION
// ============================================

async function checkDuplicate(lead: CollectedLead): Promise<boolean> {
  const existingLeads = await storage.getAllLeads();
  
  // Check by Google Place ID (most reliable)
  const byPlaceId = existingLeads.some(
    existing => existing.googleMapsUrl?.includes(lead.googlePlaceId)
  );
  if (byPlaceId) return true;
  
  // Check by email
  if (lead.email) {
    const byEmail = existingLeads.some(
      existing => existing.email?.toLowerCase() === lead.email?.toLowerCase()
    );
    if (byEmail) return true;
  }
  
  // Check by clinic name + city
  const byNameCity = existingLeads.some(
    existing =>
      existing.clinicName?.toLowerCase() === lead.clinicName.toLowerCase() &&
      existing.city?.toLowerCase() === lead.city.toLowerCase()
  );
  if (byNameCity) return true;
  
  return false;
}

// ============================================
// GENIUS API INTEGRATION
// ============================================

async function sendToGenius(leads: CollectedLead[]): Promise<{
  success: boolean;
  imported: number;
  failed: number;
}> {
  if (leads.length === 0) {
    return { success: true, imported: 0, failed: 0 };
  }
  
  const GENIUS_URL = process.env.GENIUS_IMPORT_URL || "http://localhost:5000/api/genius/import-leads";
  const API_KEY = process.env.DLG_IMPORT_API_KEY;
  
  if (!API_KEY) {
    log("DLG_IMPORT_API_KEY not configured, storing locally only", "warn");
    return { success: false, imported: 0, failed: leads.length };
  }
  
  try {
    const payload = {
      source: "helper-agent-usa",
      leads: leads.map(lead => ({
        clinicName: lead.clinicName,
        email: lead.email,
        phone: lead.phone,
        city: lead.city,
        state: lead.state,
        website: lead.website,
        country: lead.country,
        googleMapsUrl: `https://www.google.com/maps/place/?q=place_id:${lead.googlePlaceId}`,
      })),
    };
    
    const response = await fetch(GENIUS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    
    if (!response.ok) {
      if (response.status === 401) {
        log("GENIUS API key invalid, adding leads to retry queue", "error");
        helperState.retryQueue.push(...leads);
        return { success: false, imported: 0, failed: leads.length };
      }
      throw new Error(`GENIUS responded with ${response.status}`);
    }
    
    const result = await response.json();
    log(`GENIUS import: ${result.stats?.imported || 0} imported, ${result.stats?.duplicates || 0} duplicates`);
    
    return {
      success: true,
      imported: result.stats?.imported || 0,
      failed: result.stats?.errors || 0,
    };
    
  } catch (error: any) {
    log(`GENIUS import failed: ${error.message}`, "error");
    
    // Add to retry queue for later
    helperState.retryQueue.push(...leads);
    saveHelperState();
    
    return { success: false, imported: 0, failed: leads.length };
  }
}

async function retryQueuedLeads(): Promise<void> {
  if (helperState.retryQueue.length === 0) return;
  
  log(`Retrying ${helperState.retryQueue.length} queued leads...`);
  
  const toRetry = [...helperState.retryQueue];
  helperState.retryQueue = [];
  
  const result = await sendToGenius(toRetry);
  
  if (result.success) {
    helperState.dailyStats.geniusImportSuccess += result.imported;
    log(`Retry successful: ${result.imported} leads imported`);
  } else {
    helperState.dailyStats.geniusImportFailed += result.failed;
  }
  
  saveHelperState();
}

// ============================================
// MAIN COLLECTION CYCLE
// ============================================

export async function runHelperCollectionCycle(): Promise<{
  success: boolean;
  citiesProcessed: number;
  leadsCollected: number;
  leadsImported: number;
  duplicatesSkipped: number;
}> {
  if (helperState.isRunning) {
    log("Collection cycle already running, skipping...");
    return { success: false, citiesProcessed: 0, leadsCollected: 0, leadsImported: 0, duplicatesSkipped: 0 };
  }
  
  resetDailyStatsIfNeeded();
  
  // Check if daily target reached
  if (helperState.dailyStats.leadsImported >= HELPER_CONFIG.DAILY_LEAD_TARGET) {
    log(`Daily target of ${HELPER_CONFIG.DAILY_LEAD_TARGET} leads already reached. Pausing until tomorrow.`);
    return { success: true, citiesProcessed: 0, leadsCollected: 0, leadsImported: 0, duplicatesSkipped: 0 };
  }
  
  helperState.isRunning = true;
  log(`=== HELPER COLLECTION CYCLE STARTING ===`);
  
  const result = {
    success: true,
    citiesProcessed: 0,
    leadsCollected: 0,
    leadsImported: 0,
    duplicatesSkipped: 0,
  };
  
  try {
    // Retry any queued leads first
    await retryQueuedLeads();
    
    // Get next batch of cities to process
    const priorityCities = USA_CITY_LIST.filter(c => c.priority).sort(() => Math.random() - 0.5);
    const regularCities = USA_CITY_LIST.filter(c => !c.priority).sort(() => Math.random() - 0.5);
    const allCities = [...priorityCities, ...regularCities];
    
    const startIndex = helperState.currentCityIndex % allCities.length;
    const citiesToProcess = allCities.slice(startIndex, startIndex + HELPER_CONFIG.CITIES_PER_RUN);
    
    const allCollectedLeads: CollectedLead[] = [];
    const cityLeadCounts: Map<string, number> = new Map();
    
    for (const cityInfo of citiesToProcess) {
      try {
        log(`Processing: ${cityInfo.city}, ${cityInfo.state}...`);
        
        const leads = await fetchDentalClinics(cityInfo.city, cityInfo.state);
        let cityNewLeads = 0;
        
        for (const lead of leads) {
          helperState.dailyStats.leadsCollected++;
          result.leadsCollected++;
          
          // Validate lead
          const validation = validateLead(lead);
          if (!validation.isValid) {
            helperState.dailyStats.invalidLeadsRemoved++;
            continue;
          }
          
          helperState.dailyStats.leadsValidated++;
          
          // Check for duplicates
          const isDuplicate = await checkDuplicate(lead);
          if (isDuplicate) {
            helperState.dailyStats.duplicatesSkipped++;
            result.duplicatesSkipped++;
            continue;
          }
          
          // Store in local database (GENIUS reads from same DB)
          await storage.createLead({
            clinicName: lead.clinicName,
            email: lead.email,
            phone: lead.phone,
            website: lead.website,
            address: lead.address,
            city: lead.city,
            state: lead.state,
            country: lead.country,
            rating: lead.rating,
            googleMapsUrl: `https://www.google.com/maps/place/?q=place_id:${lead.googlePlaceId}`,
            source: "HELPER-Agent",
            status: "new",
            syncStatus: lead.email ? "pending" : "needs_email",
            hasValidEmail: lead.email ? "true" : "false",
          });
          
          // Count as imported since GENIUS reads from same DB
          helperState.dailyStats.leadsImported++;
          helperState.dailyStats.geniusImportSuccess++;
          result.leadsImported++;
          
          allCollectedLeads.push(lead);
          cityNewLeads++;
        }
        
        cityLeadCounts.set(`${cityInfo.city}, ${cityInfo.state}`, cityNewLeads);
        result.citiesProcessed++;
        helperState.dailyStats.citiesProcessed++;
        helperState.currentCityIndex++;
        
        log(`${cityInfo.city}: ${cityNewLeads} new leads collected`);
        
        // Delay between cities
        await sleep(HELPER_CONFIG.DELAY_BETWEEN_CITIES_MS);
        
      } catch (error: any) {
        log(`Error processing ${cityInfo.city}: ${error.message}`, "error");
        helperState.dailyStats.errorsEncountered++;
        helperState.currentCityIndex++; // Move to next city even on error
      }
    }
    
    // Note: Leads are stored directly in shared DB (GENIUS reads from same DB)
    // No need to send to GENIUS import API since we're in the same app
    if (allCollectedLeads.length > 0) {
      log(`${allCollectedLeads.length} leads now available for GENIUS email campaigns`);
    }
    
    // Update top cities
    const topCitiesArray = Array.from(cityLeadCounts.entries())
      .map(([city, leads]) => ({ city, leads }))
      .filter(c => c.leads > 0)
      .sort((a, b) => b.leads - a.leads);
    
    helperState.dailyStats.topCities = [
      ...helperState.dailyStats.topCities,
      ...topCitiesArray,
    ].sort((a, b) => b.leads - a.leads).slice(0, 10);
    
    helperState.dailyStats.lastRunAt = new Date().toISOString();
    
    // Record to daily performance
    recordHelperActivity({
      leadsCollected: result.leadsCollected,
      leadsValidated: result.leadsCollected - result.duplicatesSkipped,
      duplicatesRemoved: result.duplicatesSkipped,
      citiesProcessed: result.citiesProcessed,
    });
    
    log(`=== COLLECTION CYCLE COMPLETE ===`);
    log(`Cities: ${result.citiesProcessed}, Collected: ${result.leadsCollected}, Imported: ${result.leadsImported}, Duplicates: ${result.duplicatesSkipped}`);
    log(`Daily Progress: ${helperState.dailyStats.leadsImported}/${HELPER_CONFIG.DAILY_LEAD_TARGET} (${Math.round(helperState.dailyStats.leadsImported / HELPER_CONFIG.DAILY_LEAD_TARGET * 100)}%)`);
    
  } catch (error: any) {
    log(`Collection cycle failed: ${error.message}`, "error");
    result.success = false;
  } finally {
    helperState.isRunning = false;
    saveHelperState();
  }
  
  return result;
}

// ============================================
// SCHEDULER
// ============================================

export function startHelperScheduler(): void {
  if (helperSchedulerInterval) {
    log("HELPER scheduler already running");
    return;
  }
  
  loadHelperState();
  
  log(`\n========================================`);
  log(`       HELPER AGENT ACTIVATED          `);
  log(`========================================`);
  log(`Target: ${HELPER_CONFIG.DAILY_LEAD_TARGET} leads/day from ${USA_CITY_LIST.length} USA cities`);
  log(`Schedule: Every ${HELPER_CONFIG.RUN_INTERVAL_MINUTES} minutes`);
  log(`Cities per run: ${HELPER_CONFIG.CITIES_PER_RUN}`);
  log(`========================================\n`);
  
  helperState.schedulerActive = true;
  
  helperSchedulerInterval = setInterval(async () => {
    log("=== SCHEDULED HELPER RUN ===");
    try {
      await runHelperCollectionCycle();
    } catch (error: any) {
      log(`Scheduled run failed: ${error.message}`, "error");
    }
  }, HELPER_CONFIG.RUN_INTERVAL_MINUTES * 60 * 1000);
  
  // Run initial collection after 15 seconds
  setTimeout(async () => {
    log("Running initial HELPER collection...");
    try {
      await runHelperCollectionCycle();
    } catch (error: any) {
      log(`Initial collection failed: ${error.message}`, "error");
    }
  }, 15000);
}

export function stopHelperScheduler(): void {
  if (helperSchedulerInterval) {
    clearInterval(helperSchedulerInterval);
    helperSchedulerInterval = null;
    helperState.schedulerActive = false;
    log("HELPER scheduler stopped");
    logDailySummary();
  }
}

export function getHelperStatus(): {
  isRunning: boolean;
  schedulerActive: boolean;
  dailyStats: HelperDailyStats;
  config: typeof HELPER_CONFIG;
  totalCities: number;
  progressPercent: number;
  retryQueueSize: number;
} {
  resetDailyStatsIfNeeded();
  
  return {
    isRunning: helperState.isRunning,
    schedulerActive: helperState.schedulerActive,
    dailyStats: helperState.dailyStats,
    config: HELPER_CONFIG,
    totalCities: USA_CITY_LIST.length,
    progressPercent: Math.round((helperState.dailyStats.leadsImported / HELPER_CONFIG.DAILY_LEAD_TARGET) * 100),
    retryQueueSize: helperState.retryQueue.length,
  };
}

// ============================================
// UTILITY
// ============================================

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Initialize state on module load
loadHelperState();
