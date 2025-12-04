/**
 * Email Extractor Service for DentalMapsHelper
 * 
 * Visits clinic websites to extract contact email addresses,
 * updates lead records, and syncs enriched leads to DentalLeadGenius.
 */

import { storage } from "./storage";
import { syncLeadToDLG } from "./sync-service";
import * as fs from "fs";
import * as path from "path";

// ============================================
// Types & Configuration
// ============================================

interface ExtractorState {
  isRunning: boolean;
  lastRunAt: string | null;
  lastRunProcessed: number;
  lastRunEmailsFound: number;
  lastRunSynced: number;
  lastRunErrors: number;
  totalEmailsExtracted: number;
  failedWebsites: Record<string, { failedAt: string; reason: string }>;
}

interface ExtractionResult {
  success: boolean;
  processed: number;
  emailsFound: number;
  syncedToGenius: number;
  skipped: number;
  errors: number;
  details: Array<{
    leadId: number;
    clinicName: string;
    website: string;
    emailFound: string | null;
    synced: boolean;
    error?: string;
  }>;
}

interface ExtractorStatus {
  totalLeads: number;
  leadsWithoutEmail: number;
  leadsWithEmail: number;
  leadsWithWebsite: number;
  leadsEligibleForExtraction: number;
  lastRunAt: string | null;
  lastRunProcessed: number;
  lastRunEmailsFound: number;
  isRunning: boolean;
  schedulerActive: boolean;
  nextScheduledRun: string | null;
}

const STATE_FILE = path.join(process.cwd(), "data", "email_extractor_state.json");

// Email patterns to prefer (in order of preference)
const PREFERRED_EMAIL_PREFIXES = [
  "info",
  "contact",
  "office",
  "reception",
  "hello",
  "appointments",
  "booking",
  "inquiries",
  "enquiries",
  "admin",
  "frontdesk",
  "dental",
  "clinic",
  "practice",
  "team",
  "help",
  "support",
];

// Patterns to reject
const REJECTED_EMAIL_PATTERNS = [
  /noreply/i,
  /no-reply/i,
  /donotreply/i,
  /unsubscribe/i,
  /bounce/i,
  /mailer-daemon/i,
  /postmaster/i,
  /@example\./i,
  /@test\./i,
  /@localhost/i,
  /\.png$/i,
  /\.jpg$/i,
  /\.gif$/i,
  /\.svg$/i,
  /\.webp$/i,
  /sentry/i,
  /tracking/i,
  /analytics/i,
];

// Valid TLDs for email validation
const VALID_TLDS = [
  "com", "net", "org", "edu", "gov", "co", "io", "ca", "us", "uk", 
  "au", "nz", "de", "fr", "es", "it", "nl", "be", "ch", "at",
  "dental", "health", "clinic", "care", "medical", "dentist",
  "biz", "info", "pro", "me", "tv", "cc", "in", "mx", "br",
];

// ============================================
// State Management
// ============================================

let extractorState: ExtractorState = {
  isRunning: false,
  lastRunAt: null,
  lastRunProcessed: 0,
  lastRunEmailsFound: 0,
  lastRunSynced: 0,
  lastRunErrors: 0,
  totalEmailsExtracted: 0,
  failedWebsites: {},
};

let schedulerInterval: NodeJS.Timeout | null = null;
let nextScheduledRun: Date | null = null;

function loadState(): void {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = fs.readFileSync(STATE_FILE, "utf-8");
      const parsed = JSON.parse(data);
      extractorState = { ...extractorState, ...parsed };
      log(`Loaded extractor state: ${extractorState.totalEmailsExtracted} emails extracted previously`);
    }
  } catch (error) {
    log(`Failed to load extractor state: ${error}`, "warn");
  }
}

function saveState(): void {
  try {
    const dir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    const tempFile = STATE_FILE + ".tmp";
    fs.writeFileSync(tempFile, JSON.stringify(extractorState, null, 2));
    fs.renameSync(tempFile, STATE_FILE);
  } catch (error) {
    log(`Failed to save extractor state: ${error}`, "error");
  }
}

// Initialize state on module load
loadState();

// ============================================
// Logging
// ============================================

function log(message: string, level: "info" | "warn" | "error" = "info"): void {
  const timestamp = new Date().toISOString();
  const prefix = "[EMAIL-EXTRACTOR]";
  const levelTag = `[${level.toUpperCase()}]`;
  console.log(`[${timestamp}] ${prefix} ${levelTag} ${message}`);
}

// ============================================
// Email Extraction Logic
// ============================================

/**
 * Extract emails from HTML content
 */
function extractEmailsFromHtml(html: string): string[] {
  const emails: Set<string> = new Set();
  
  // Pattern 1: mailto: links
  const mailtoRegex = /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
  let match;
  while ((match = mailtoRegex.exec(html)) !== null) {
    const email = match[1].toLowerCase().trim();
    if (isValidEmail(email)) {
      emails.add(email);
    }
  }
  
  // Pattern 2: href="mailto:..." with potential query params
  const mailtoHrefRegex = /href=["']mailto:([^"'?]+)/gi;
  while ((match = mailtoHrefRegex.exec(html)) !== null) {
    const email = match[1].toLowerCase().trim();
    if (isValidEmail(email)) {
      emails.add(email);
    }
  }
  
  // Pattern 3: Email pattern in visible text
  const emailRegex = /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g;
  while ((match = emailRegex.exec(html)) !== null) {
    const email = match[1].toLowerCase().trim();
    if (isValidEmail(email)) {
      emails.add(email);
    }
  }
  
  // Pattern 4: Obfuscated emails (common patterns)
  // e.g., "info [at] clinic [dot] com" or "info(at)clinic(dot)com"
  const obfuscatedRegex = /\b([a-zA-Z0-9._%+-]+)\s*[\[\(]?\s*(?:at|@)\s*[\]\)]?\s*([a-zA-Z0-9.-]+)\s*[\[\(]?\s*(?:dot|\.)\s*[\]\)]?\s*([a-zA-Z]{2,})\b/gi;
  while ((match = obfuscatedRegex.exec(html)) !== null) {
    const email = `${match[1]}@${match[2]}.${match[3]}`.toLowerCase().trim();
    if (isValidEmail(email)) {
      emails.add(email);
    }
  }
  
  return Array.from(emails);
}

/**
 * Validate an email address
 */
function isValidEmail(email: string): boolean {
  if (!email || typeof email !== "string") return false;
  
  // Basic format check
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!emailRegex.test(email)) return false;
  
  // Check for rejected patterns
  for (const pattern of REJECTED_EMAIL_PATTERNS) {
    if (pattern.test(email)) return false;
  }
  
  // Check TLD
  const parts = email.split(".");
  const tld = parts[parts.length - 1].toLowerCase();
  if (!VALID_TLDS.includes(tld)) {
    // Allow any 2-3 character TLD (country codes)
    if (tld.length < 2 || tld.length > 6) return false;
  }
  
  // Check for reasonable length
  if (email.length > 100) return false;
  
  return true;
}

/**
 * Score and select the best email from a list
 */
function selectBestEmail(emails: string[]): string | null {
  if (emails.length === 0) return null;
  if (emails.length === 1) return emails[0];
  
  // Score each email
  const scored = emails.map(email => {
    let score = 0;
    const localPart = email.split("@")[0].toLowerCase();
    
    // Prefer generic contact emails
    const prefixIndex = PREFERRED_EMAIL_PREFIXES.findIndex(prefix => 
      localPart.startsWith(prefix) || localPart === prefix
    );
    
    if (prefixIndex !== -1) {
      score += (PREFERRED_EMAIL_PREFIXES.length - prefixIndex) * 10;
    }
    
    // Prefer shorter emails (likely more generic)
    score -= email.length * 0.1;
    
    // Bonus for common business email patterns
    if (localPart.includes("dental") || localPart.includes("clinic")) {
      score += 5;
    }
    
    return { email, score };
  });
  
  // Sort by score descending
  scored.sort((a, b) => b.score - a.score);
  
  return scored[0].email;
}

/**
 * Fetch website HTML with proper error handling
 */
async function fetchWebsiteHtml(url: string, timeoutMs: number = 10000): Promise<{ html: string | null; error?: string }> {
  try {
    // Normalize URL
    let normalizedUrl = url.trim();
    if (!normalizedUrl.startsWith("http://") && !normalizedUrl.startsWith("https://")) {
      normalizedUrl = "https://" + normalizedUrl;
    }
    
    // Remove trailing slashes for consistency
    normalizedUrl = normalizedUrl.replace(/\/+$/, "");
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    
    const response = await fetch(normalizedUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; DentalMapsHelper/1.0; +https://dental-lead-genius-1-shoibaali10.replit.app)",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
      signal: controller.signal,
      redirect: "follow",
    });
    
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      return { html: null, error: `HTTP ${response.status}` };
    }
    
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return { html: null, error: "Not HTML content" };
    }
    
    const html = await response.text();
    return { html };
    
  } catch (error: any) {
    if (error.name === "AbortError") {
      return { html: null, error: "Timeout" };
    }
    return { html: null, error: error.message || "Unknown error" };
  }
}

/**
 * Try to extract email from a clinic website
 */
async function extractEmailFromWebsite(website: string): Promise<{ email: string | null; error?: string }> {
  // Fetch main page
  const result = await fetchWebsiteHtml(website);
  
  if (!result.html) {
    return { email: null, error: result.error };
  }
  
  // Extract emails from main page
  let emails = extractEmailsFromHtml(result.html);
  
  // If no emails found, try common contact page URLs
  if (emails.length === 0) {
    const contactPages = ["/contact", "/contact-us", "/about", "/about-us", "/contacto"];
    
    for (const contactPath of contactPages) {
      // Add small delay between requests
      await sleep(500);
      
      let baseUrl = website.trim();
      if (!baseUrl.startsWith("http")) {
        baseUrl = "https://" + baseUrl;
      }
      baseUrl = baseUrl.replace(/\/+$/, "");
      
      const contactResult = await fetchWebsiteHtml(baseUrl + contactPath);
      if (contactResult.html) {
        const contactEmails = extractEmailsFromHtml(contactResult.html);
        emails = [...emails, ...contactEmails];
        
        if (emails.length > 0) break; // Found emails, stop searching
      }
    }
  }
  
  // Select best email
  const bestEmail = selectBestEmail(emails);
  
  return { email: bestEmail };
}

// ============================================
// Helper Functions
// ============================================

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Check if a website has recently failed
 */
function hasRecentlyFailed(website: string): boolean {
  const failure = extractorState.failedWebsites[website];
  if (!failure) return false;
  
  // Consider failed if within last 24 hours
  const failedAt = new Date(failure.failedAt);
  const hoursSinceFailure = (Date.now() - failedAt.getTime()) / (1000 * 60 * 60);
  
  return hoursSinceFailure < 24;
}

/**
 * Mark a website as failed
 */
function markWebsiteFailed(website: string, reason: string): void {
  extractorState.failedWebsites[website] = {
    failedAt: new Date().toISOString(),
    reason,
  };
  
  // Clean up old failures (older than 7 days)
  const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
  for (const [url, failure] of Object.entries(extractorState.failedWebsites)) {
    if (new Date(failure.failedAt).getTime() < sevenDaysAgo) {
      delete extractorState.failedWebsites[url];
    }
  }
  
  saveState();
}

// ============================================
// Main Extraction Functions
// ============================================

/**
 * Run the email extraction job
 */
export async function runEmailExtraction(limit: number = 20): Promise<ExtractionResult> {
  if (extractorState.isRunning) {
    return {
      success: false,
      processed: 0,
      emailsFound: 0,
      syncedToGenius: 0,
      skipped: 0,
      errors: 0,
      details: [],
    };
  }
  
  extractorState.isRunning = true;
  log(`=== Starting Email Extraction (limit: ${limit}) ===`);
  
  const result: ExtractionResult = {
    success: true,
    processed: 0,
    emailsFound: 0,
    syncedToGenius: 0,
    skipped: 0,
    errors: 0,
    details: [],
  };
  
  try {
    // Get all leads
    const allLeads = await storage.getAllLeads();
    
    // Filter to leads that need email extraction
    const eligibleLeads = allLeads.filter(lead => {
      // Must have no email
      if (lead.email && lead.email.trim() !== "") return false;
      
      // Must have a website
      if (!lead.website || lead.website.trim() === "") return false;
      
      // Skip recently failed websites
      if (hasRecentlyFailed(lead.website)) return false;
      
      return true;
    });
    
    log(`Found ${eligibleLeads.length} leads eligible for email extraction`);
    
    // Process up to limit leads
    const leadsToProcess = eligibleLeads.slice(0, limit);
    
    for (const lead of leadsToProcess) {
      result.processed++;
      
      const detailEntry: ExtractionResult["details"][0] = {
        leadId: lead.id,
        clinicName: lead.clinicName,
        website: lead.website!,
        emailFound: null,
        synced: false,
      };
      
      try {
        log(`Processing lead ${lead.id}: ${lead.clinicName} (${lead.website})`);
        
        // Extract email from website
        const extraction = await extractEmailFromWebsite(lead.website!);
        
        if (extraction.error) {
          log(`  Failed to fetch website: ${extraction.error}`, "warn");
          markWebsiteFailed(lead.website!, extraction.error);
          result.skipped++;
          detailEntry.error = extraction.error;
        } else if (!extraction.email) {
          log(`  No email found on website`);
          result.skipped++;
          detailEntry.error = "No email found";
        } else {
          log(`  Found email: ${extraction.email}`);
          detailEntry.emailFound = extraction.email;
          result.emailsFound++;
          
          // Update lead with email
          const updatedLead = await storage.updateLead({
            id: lead.id,
            email: extraction.email,
            syncStatus: "pending", // Mark for re-sync
          });
          
          if (updatedLead) {
            // Sync to DentalLeadGenius
            try {
              const syncResult = await syncLeadToDLG(updatedLead);
              if (syncResult.success) {
                log(`  Synced to DentalLeadGenius`);
                result.syncedToGenius++;
                detailEntry.synced = true;
                extractorState.totalEmailsExtracted++;
              } else {
                log(`  Sync failed: ${syncResult.error}`, "warn");
                detailEntry.error = `Sync failed: ${syncResult.error}`;
              }
            } catch (syncError: any) {
              log(`  Sync error: ${syncError.message}`, "error");
              detailEntry.error = `Sync error: ${syncError.message}`;
            }
          }
        }
        
      } catch (error: any) {
        log(`  Error processing lead: ${error.message}`, "error");
        result.errors++;
        detailEntry.error = error.message;
      }
      
      result.details.push(detailEntry);
      
      // Rate limiting: wait between requests
      await sleep(1500); // 1.5 seconds between requests
    }
    
    // Update state
    extractorState.lastRunAt = new Date().toISOString();
    extractorState.lastRunProcessed = result.processed;
    extractorState.lastRunEmailsFound = result.emailsFound;
    extractorState.lastRunSynced = result.syncedToGenius;
    extractorState.lastRunErrors = result.errors;
    saveState();
    
    log(`=== Email Extraction Complete ===`);
    log(`  Processed: ${result.processed}, Emails Found: ${result.emailsFound}, Synced: ${result.syncedToGenius}, Errors: ${result.errors}`);
    
  } catch (error: any) {
    log(`Email extraction failed: ${error.message}`, "error");
    result.success = false;
  } finally {
    extractorState.isRunning = false;
  }
  
  return result;
}

/**
 * Get current status of the email extractor
 */
export async function getExtractorStatus(): Promise<ExtractorStatus> {
  const allLeads = await storage.getAllLeads();
  
  const leadsWithEmail = allLeads.filter(l => l.email && l.email.trim() !== "").length;
  const leadsWithWebsite = allLeads.filter(l => l.website && l.website.trim() !== "").length;
  const leadsWithoutEmail = allLeads.length - leadsWithEmail;
  
  // Leads eligible = has website, no email, not recently failed
  const eligibleLeads = allLeads.filter(lead => {
    if (lead.email && lead.email.trim() !== "") return false;
    if (!lead.website || lead.website.trim() === "") return false;
    if (hasRecentlyFailed(lead.website)) return false;
    return true;
  }).length;
  
  return {
    totalLeads: allLeads.length,
    leadsWithoutEmail,
    leadsWithEmail,
    leadsWithWebsite,
    leadsEligibleForExtraction: eligibleLeads,
    lastRunAt: extractorState.lastRunAt,
    lastRunProcessed: extractorState.lastRunProcessed,
    lastRunEmailsFound: extractorState.lastRunEmailsFound,
    isRunning: extractorState.isRunning,
    schedulerActive: schedulerInterval !== null,
    nextScheduledRun: nextScheduledRun?.toISOString() || null,
  };
}

/**
 * Clear failed websites cache (to retry them)
 */
export function clearFailedWebsites(): void {
  extractorState.failedWebsites = {};
  saveState();
  log("Cleared failed websites cache");
}

// ============================================
// Scheduler
// ============================================

const SCHEDULER_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const BATCH_SIZE = 15; // Process 15 leads per batch

/**
 * Start the email extraction scheduler
 */
export function startEmailExtractorScheduler(): void {
  if (schedulerInterval) {
    log("Email extractor scheduler already running");
    return;
  }
  
  log(`Starting email extractor scheduler - will run every 30 minutes, processing ${BATCH_SIZE} leads per batch`);
  
  // Calculate next run
  nextScheduledRun = new Date(Date.now() + SCHEDULER_INTERVAL_MS);
  
  schedulerInterval = setInterval(async () => {
    log("Scheduled email extraction starting...");
    nextScheduledRun = new Date(Date.now() + SCHEDULER_INTERVAL_MS);
    
    try {
      await runEmailExtraction(BATCH_SIZE);
    } catch (error: any) {
      log(`Scheduled extraction failed: ${error.message}`, "error");
    }
  }, SCHEDULER_INTERVAL_MS);
  
  // Run initial extraction after a short delay
  setTimeout(async () => {
    log("Running initial email extraction...");
    try {
      await runEmailExtraction(BATCH_SIZE);
    } catch (error: any) {
      log(`Initial extraction failed: ${error.message}`, "error");
    }
  }, 5000); // 5 second delay after startup
}

/**
 * Stop the email extraction scheduler
 */
export function stopEmailExtractorScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    nextScheduledRun = null;
    log("Email extractor scheduler stopped");
  }
}

/**
 * Check if scheduler is running
 */
export function isExtractorSchedulerRunning(): boolean {
  return schedulerInterval !== null;
}
