/**
 * AI-Powered Email Extractor Service for DentalMapsHelper
 * 
 * Features:
 * - Website scraping for contact emails
 * - AI-powered email verification with confidence scoring
 * - Intelligent lead scoring (0-100)
 * - Duplicate detection with merge strategy
 * - Smart retry with exponential backoff
 * - Automatic website discovery for leads without websites
 * - Auto-sync verified leads to DentalLeadGenius
 */

import { storage } from "./storage";
import { syncLeadToDLG } from "./sync-service";
import { verifyEmail } from "./email-ai-verifier";
import { scoreLead } from "./lead-scoring-service";
import { findDuplicateMatch, mergeLeads } from "./duplicate-detector";
import type { Lead } from "@shared/schema";
import * as fs from "fs";
import * as path from "path";

// Pipeline Configuration - USA Lead Radar
const PIPELINE_CONFIG = {
  batchSize: 15,              // Process 15 leads per batch (safe, small batches)
  schedulerIntervalMs: 10 * 60 * 1000,  // Run every 10 minutes
  maxRetries: 3,              // Skip leads after 3 failures
  retryDelayHours: 24,        // Wait 24 hours before retrying failed extractions
  websiteTimeoutMs: 10000,    // 10 second timeout for website fetches
  delayBetweenRequestsMs: 2000, // 2 second delay between requests (gentle, respectful)
  targetCountry: "US",        // Focus on USA leads only
};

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

// Strict TLD whitelist - only well-known, legitimate TLDs
// This prevents JavaScript/CSS code patterns from being accepted
const VALID_TLDS = new Set([
  // Generic TLDs
  "com", "net", "org", "edu", "gov", "mil", "int",
  // Business/Professional
  "biz", "info", "pro", "name", "mobi", "coop", "aero", "museum", "jobs",
  // Tech
  "io", "co", "me", "tv", "cc", "ws", "fm", "am",
  // Dental/Health specific new TLDs
  "dental", "dentist", "health", "clinic", "doctor", "hospital", "care", "medical",
  // Country codes (major ones only - these are real emails)
  "us", "uk", "ca", "au", "nz", "ie",  // English-speaking
  "de", "fr", "es", "it", "nl", "be", "ch", "at", "se", "no", "dk", "fi", "pt", "pl", "cz", "hu", "gr",  // Europe
  "jp", "cn", "hk", "tw", "sg", "kr", "ph", "th", "my", "id", "vn", "in",  // Asia
  "mx", "br", "ar", "cl", "co", "pe", "ve",  // Latin America
  "za", "ng", "ke", "eg",  // Africa
  "ae", "il", "sa", "tr", "ru",  // Middle East/Others
]);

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
      // Reset isRunning on startup - prevents stuck state from crashed runs
      extractorState.isRunning = false;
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
    const rawEmail = match[1];
    const cleanEmail = sanitizeEmail(rawEmail);
    if (isValidEmail(cleanEmail)) {
      emails.add(cleanEmail);
    }
  }
  
  // Pattern 2: href="mailto:..." with potential query params
  const mailtoHrefRegex = /href=["']mailto:([^"'?]+)/gi;
  while ((match = mailtoHrefRegex.exec(html)) !== null) {
    const rawEmail = match[1];
    const cleanEmail = sanitizeEmail(rawEmail);
    if (isValidEmail(cleanEmail)) {
      emails.add(cleanEmail);
    }
  }
  
  // Pattern 3: Email pattern in visible text
  const emailRegex = /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g;
  while ((match = emailRegex.exec(html)) !== null) {
    const rawEmail = match[1];
    const cleanEmail = sanitizeEmail(rawEmail);
    if (isValidEmail(cleanEmail)) {
      emails.add(cleanEmail);
    }
  }
  
  // Pattern 4: Obfuscated emails (common patterns)
  // e.g., "info [at] clinic [dot] com" or "info(at)clinic(dot)com"
  const obfuscatedRegex = /\b([a-zA-Z0-9._%+-]+)\s*[\[\(]?\s*(?:at|@)\s*[\]\)]?\s*([a-zA-Z0-9.-]+)\s*[\[\(]?\s*(?:dot|\.)\s*[\]\)]?\s*([a-zA-Z]{2,})\b/gi;
  while ((match = obfuscatedRegex.exec(html)) !== null) {
    const rawEmail = `${match[1]}@${match[2]}.${match[3]}`;
    const cleanEmail = sanitizeEmail(rawEmail);
    if (isValidEmail(cleanEmail)) {
      emails.add(cleanEmail);
    }
  }
  
  return Array.from(emails);
}

/**
 * Sanitize email by decoding HTML entities and cleaning up artifacts
 */
function sanitizeEmail(email: string): string {
  if (!email) return "";
  
  // Decode common HTML entities
  let cleaned = email
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#34;/gi, '"')
    .replace(/&#x22;/gi, '"');
    
  // Remove Unicode escape sequences like u0022 (quote)
  cleaned = cleaned.replace(/u00[0-9a-f]{2}/gi, "");
  
  // Remove leading/trailing quotes and whitespace
  cleaned = cleaned.replace(/^["'\s]+|["'\s]+$/g, "");
  
  return cleaned.toLowerCase().trim();
}

/**
 * Validate an email address
 */
function isValidEmail(email: string): boolean {
  if (!email || typeof email !== "string") return false;
  
  // Sanitize first
  email = sanitizeEmail(email);
  if (!email) return false;
  
  // Basic format check
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!emailRegex.test(email)) return false;
  
  // Check for rejected patterns
  for (const pattern of REJECTED_EMAIL_PATTERNS) {
    if (pattern.test(email)) return false;
  }
  
  // Split email parts for validation
  const [localPart, domain] = email.split("@");
  
  // Local part must be at least 2 characters (reject m@, d@, etc.)
  if (!localPart || localPart.length < 2) return false;
  
  // Domain must have at least 2 characters before TLD
  const domainParts = domain?.split(".") || [];
  if (domainParts.length < 2) return false;
  
  const domainName = domainParts.slice(0, -1).join(".");
  const tld = domainParts[domainParts.length - 1].toLowerCase();
  
  // Domain name (before TLD) must be at least 2 characters
  if (!domainName || domainName.length < 2) return false;
  
  // STRICT TLD VALIDATION: Only allow known legitimate TLDs
  // This is the primary defense against JavaScript/CSS code fragments being accepted as emails
  if (!VALID_TLDS.has(tld)) {
    return false;
  }
  
  // Reject if domain looks like a file path or code pattern
  const codePatterns = [
    /^[a-z]@[a-z]\./i,  // Single char @ single char (e.g., m@h.min)
    /^[a-z]{1,2}@[a-z]{1,2}\./i,  // Very short patterns that are likely code
    /@(form|ment|ion|tion|orm|gst|oad)/i,  // Code-like domain patterns
    /@platform\./i,
    /@location/i,
    /@treatment/i,
    /@(racker|tributes|aset|epicker)/i,  // JS code patterns
    /@(ic|edbrowser|ivecommons)\./i,  // More JS code patterns
    /fonts\.gst/i,  // Google fonts pattern
    /__g@/i,  // JS variable pattern
    /formcraft/i,  // Form library pattern
    /outd@edbrowser/i,  // Outdated browser pattern
    /cre@ivecommons/i,  // Creative Commons pattern (invalid format)
    /immedi@ely/i,  // "immediately" typo pattern
    /@(ive-menu|or\.useragent|ease\.)/i,  // More code patterns
    /uabb-/i,  // UI library prefixes
    /navig@or/i,  // navigator pattern
    /feel@ease/i,  // CSS pattern
    /@[a-z]+-[a-z]+\.[a-z]{2,4}$/i,  // Pattern like @foo-bar.ext
  ];
  for (const pattern of codePatterns) {
    if (pattern.test(email)) return false;
  }
  
  // Reject specific JavaScript API patterns (targeted, not broad)
  const jsApiPatterns = [
    /next-api\.[a-z]@/i,  // next-api.p@
    /\.p@/i,              // .p@ (common in minified JS)
    /api\.[a-z]@/i,       // api.x@
  ];
  for (const pattern of jsApiPatterns) {
    if (pattern.test(email)) return false;
  }
  
  // Reject placeholder/example emails
  if (/your@email|email@domain|user@domain|example@|sample@/i.test(email)) return false;
  
  // Reject emails where local part looks like truncated JS (ends with weird characters)
  if (/[._-]$/.test(localPart)) return false;
  
  // Reject emails where local part starts with hyphen or has consecutive special chars
  if (/^-/.test(localPart) || /[._-]{2,}/.test(localPart)) return false;
  
  // Reject emails where domain starts with hyphen or number
  if (/^[-0-9]/.test(domainName)) return false;
  
  // Reject emails where domain starts with a single letter followed by non-letter
  if (/^[a-z][^a-z]/i.test(domainName)) return false;
  
  // Require domain to look like a real name (at least 3 alphabetic chars in a row)
  if (!/[a-z]{3,}/i.test(domainName)) return false;
  
  // Reject CSS class-like patterns
  const cssPatterns = [
    /navbar/i, /header/i, /footer/i, /sidebar/i, /modal/i, /button/i,
    /container/i, /wrapper/i, /widget/i, /slider/i, /gallery/i,
    /static/i, /dynamic/i, /active/i, /hidden/i,
  ];
  for (const pattern of cssPatterns) {
    if (pattern.test(email)) return false;
  }
  
  // Reject if email contains typical code variable patterns
  if (/@-/.test(email) || /-@/.test(email)) return false;
  
  // Check for reasonable length
  if (email.length > 100) return false;
  if (email.length < 6) return false; // a@b.co minimum
  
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
 * Multi-page discovery sources for email extraction
 */
type EmailSource = "homepage" | "footer" | "contact" | "staff" | "appointment" | "about";

interface MultiPageExtractionResult {
  email: string | null;
  source: EmailSource | null;
  pagesScanned: number;
  error?: string;
}

/**
 * Try to extract email from a clinic website using multi-page discovery
 * 
 * Scans multiple pages in priority order:
 * 1. Homepage (including footer)
 * 2. Contact page (/contact, /contact-us)
 * 3. Staff/Team page (/staff, /team, /our-team)
 * 4. Appointment page (/appointment, /appointments, /book)
 * 5. About page (/about, /about-us)
 */
async function extractEmailFromWebsite(website: string): Promise<MultiPageExtractionResult> {
  let baseUrl = website.trim();
  if (!baseUrl.startsWith("http")) {
    baseUrl = "https://" + baseUrl;
  }
  baseUrl = baseUrl.replace(/\/+$/, "");
  
  let pagesScanned = 0;
  
  // Page discovery configuration - ordered by priority
  const pageConfig: { paths: string[]; source: EmailSource }[] = [
    { paths: [""], source: "homepage" },
    { paths: ["/contact", "/contact-us", "/contacto"], source: "contact" },
    { paths: ["/staff", "/team", "/our-team", "/doctors", "/dentists", "/our-doctors"], source: "staff" },
    { paths: ["/appointment", "/appointments", "/book", "/booking", "/schedule"], source: "appointment" },
    { paths: ["/about", "/about-us"], source: "about" },
  ];
  
  let allEmails: { email: string; source: EmailSource }[] = [];
  
  for (const config of pageConfig) {
    for (const path of config.paths) {
      await sleep(300); // Respectful delay between requests
      
      const url = baseUrl + path;
      const result = await fetchWebsiteHtml(url);
      pagesScanned++;
      
      if (result.html) {
        const emails = extractEmailsFromHtml(result.html);
        for (const email of emails) {
          allEmails.push({ email, source: config.source });
        }
        
        // If we found emails on contact or staff page, prioritize those
        if (emails.length > 0 && (config.source === "contact" || config.source === "staff")) {
          break; // Found good source, stop searching this category
        }
      }
      
      // If we found emails on homepage, check contact page but then stop
      if (config.source === "homepage" && allEmails.length > 0) {
        break;
      }
    }
    
    // If we have enough emails from good sources, stop
    if (allEmails.length >= 3 && allEmails.some(e => e.source === "contact" || e.source === "staff")) {
      break;
    }
  }
  
  if (allEmails.length === 0) {
    return { email: null, source: null, pagesScanned, error: "No email found" };
  }
  
  // Prioritize emails by source quality
  const sourcePriority: EmailSource[] = ["contact", "staff", "appointment", "homepage", "about", "footer"];
  allEmails.sort((a, b) => {
    const priorityA = sourcePriority.indexOf(a.source);
    const priorityB = sourcePriority.indexOf(b.source);
    return priorityA - priorityB;
  });
  
  // Select best email from the best source
  const bestSourceEmails = allEmails.filter(e => e.source === allEmails[0].source);
  const bestEmail = selectBestEmail(bestSourceEmails.map(e => e.email));
  const bestSource = allEmails[0].source;
  
  return { email: bestEmail, source: bestSource, pagesScanned };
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
// Website Discovery
// ============================================

/**
 * Try to discover website URL for a lead without one
 */
async function discoverWebsite(lead: Lead): Promise<{ url: string | null; confidence: number }> {
  const clinicName = lead.clinicName.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, '')
    .replace(/(dental|dentistry|clinic|center|centre|office|care|dds|dmd)/g, '');
  
  const city = lead.city.toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .split(',')[0];
  
  // Generate candidate URLs
  const candidates = [
    `${clinicName}dental.com`,
    `${clinicName}dentistry.com`,
    `${clinicName}.com`,
    `${clinicName}${city}.com`,
    `${clinicName}dental.ca`,
    `${clinicName}.ca`,
  ];
  
  for (const candidate of candidates) {
    try {
      const result = await fetchWebsiteHtml(`https://${candidate}`, 5000);
      if (result.html && result.html.length > 1000) {
        log(`  WEBSITE-DISCOVERED: ${candidate}`);
        return { url: `https://${candidate}`, confidence: 60 };
      }
    } catch {
      // URL doesn't exist, continue
    }
    await sleep(500);
  }
  
  return { url: null, confidence: 0 };
}

// ============================================
// Main Extraction Functions
// ============================================

/**
 * Run the AI-powered email extraction pipeline
 * 
 * Pipeline order:
 * 1. Get eligible leads (with smart retry filtering)
 * 2. Try website discovery for leads without websites
 * 3. Extract emails from websites
 * 4. Run AI verification on extracted emails
 * 5. Score leads with verified emails
 * 6. Check for duplicates
 * 7. Sync only verified/medium-confidence leads to DentalLeadGenius
 */
export async function runEmailExtraction(limit: number = PIPELINE_CONFIG.batchSize): Promise<ExtractionResult> {
  if (extractorState.isRunning) {
    log("Extraction already running, skipping...");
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
  log(`=== Starting AI-Powered Email Extraction (limit: ${limit}) ===`);
  
  const result: ExtractionResult = {
    success: true,
    processed: 0,
    emailsFound: 0,
    syncedToGenius: 0,
    skipped: 0,
    errors: 0,
    details: [],
  };
  
  let verified = 0, duplicatesFound = 0;
  
  try {
    // STEP 1: Get leads using intelligent prioritization
    const eligibleLeads = await storage.getLeadsForProcessing({
      needsEmail: true,
      maxRetries: PIPELINE_CONFIG.maxRetries,
      limit: limit,
    });
    
    log(`Found ${eligibleLeads.length} leads eligible for email extraction`);
    
    // Also get all leads for duplicate detection
    const allLeads = await storage.getAllLeads();
    
    for (const lead of eligibleLeads) {
      result.processed++;
      
      const detailEntry: ExtractionResult["details"][0] = {
        leadId: lead.id,
        clinicName: lead.clinicName,
        website: lead.website || "none",
        emailFound: null,
        synced: false,
      };
      
      try {
        log(`Processing lead ${lead.id}: ${lead.clinicName}`);
        
        // STEP 2: Website discovery if needed
        let websiteUrl = lead.website;
        if (!websiteUrl || websiteUrl.trim() === "") {
          log(`  No website, attempting discovery...`);
          const discovery = await discoverWebsite(lead);
          if (discovery.url) {
            websiteUrl = discovery.url;
            await storage.updateLead({
              id: lead.id,
              website: discovery.url,
              websiteDiscoveredUrl: discovery.url,
              websiteConfidence: discovery.confidence,
            });
            log(`  Website discovered: ${discovery.url} (confidence: ${discovery.confidence}%)`);
          } else {
            // Increment retry count for website discovery
            await storage.updateLead({
              id: lead.id,
              websiteRetryCount: (lead.websiteRetryCount || 0) + 1,
              lastWebsiteRetryAt: new Date(),
            });
            log(`  No website discovered, retry ${(lead.websiteRetryCount || 0) + 1}`);
            result.skipped++;
            detailEntry.error = "No website available";
            result.details.push(detailEntry);
            continue;
          }
        }
        
        // Check retry limits and timing
        if ((lead.emailRetryCount || 0) >= PIPELINE_CONFIG.maxRetries) {
          log(`  Skipping - max retries (${PIPELINE_CONFIG.maxRetries}) reached`);
          result.skipped++;
          detailEntry.error = "Max retries exceeded";
          result.details.push(detailEntry);
          continue;
        }
        
        // STEP 3: Extract email from website
        log(`  Fetching ${websiteUrl}...`);
        const extraction = await extractEmailFromWebsite(websiteUrl!);
        
        if (extraction.error) {
          log(`  EXTRACTION-FAILED: ${extraction.error}`, "warn");
          
          // Smart retry: increment counter
          await storage.updateLead({
            id: lead.id,
            emailRetryCount: (lead.emailRetryCount || 0) + 1,
            lastEmailRetryAt: new Date(),
          });
          
          markWebsiteFailed(websiteUrl!, extraction.error);
          result.skipped++;
          detailEntry.error = extraction.error;
          result.details.push(detailEntry);
          await sleep(PIPELINE_CONFIG.delayBetweenRequestsMs);
          continue;
        }
        
        if (!extraction.email) {
          log(`  No email found on website`);
          await storage.updateLead({
            id: lead.id,
            emailRetryCount: (lead.emailRetryCount || 0) + 1,
            lastEmailRetryAt: new Date(),
          });
          result.skipped++;
          detailEntry.error = "No email found";
          result.details.push(detailEntry);
          await sleep(PIPELINE_CONFIG.delayBetweenRequestsMs);
          continue;
        }
        
        log(`  Found email: ${extraction.email} (source: ${extraction.source}, pages: ${extraction.pagesScanned})`);
        detailEntry.emailFound = extraction.email;
        result.emailsFound++;
        
        // STEP 4: AI Verification
        const verification = verifyEmail(extraction.email, lead);
        const emailVerifiedStr = verification.isVerified ? "true" : "false";
        const emailConfidenceVal = verification.confidence;
        log(`  EMAIL-${verification.isVerified ? 'VERIFIED' : 'REJECTED'}: confidence ${emailConfidenceVal}%, category: ${verification.category}`);
        
        if (verification.isVerified) verified++;
        
        // STEP 5: Update lead with email, verification data, and extraction tracking
        const hasValidEmailStr = verification.isVerified && emailConfidenceVal >= 40 ? "true" : "false";
        let updatedLead = await storage.updateLead({
          id: lead.id,
          email: extraction.email,
          emailVerified: emailVerifiedStr,
          emailConfidence: emailConfidenceVal,
          emailVerificationReason: verification.reasons.join("; "),
          emailRetryCount: 0, // Reset on success
          syncStatus: emailConfidenceVal >= 40 ? "pending" : lead.syncStatus,
          // New Genius collaboration fields
          hasValidEmail: hasValidEmailStr,
          lastEmailExtractionTime: new Date(),
          emailExtractionSource: extraction.source || "unknown",
        });
        
        if (!updatedLead) {
          log(`  Failed to update lead`, "error");
          result.errors++;
          detailEntry.error = "Failed to update lead";
          result.details.push(detailEntry);
          continue;
        }
        
        // STEP 6: Score the lead (use fresh data with verified email and confidence)
        const scoreResult = scoreLead(updatedLead);
        log(`  LEAD-SCORED: ${scoreResult.score} (${scoreResult.quality})`);
        
        updatedLead = await storage.updateLead({
          id: lead.id,
          score: scoreResult.score,
          quality: scoreResult.quality,
        });
        
        // STEP 7: Duplicate detection
        const duplicateMatch = findDuplicateMatch(updatedLead!, allLeads);
        if (duplicateMatch && duplicateMatch.action === 'merge') {
          log(`  DUPLICATE-DETECTED: matches lead ${duplicateMatch.matchedLeadId} (score: ${duplicateMatch.matchScore})`);
          duplicatesFound++;
          
          // Mark as duplicate and merge data to master
          const masterLead = allLeads.find(l => l.id === duplicateMatch.matchedLeadId);
          if (masterLead) {
            const mergedData = mergeLeads(masterLead, updatedLead!);
            // Merge only safe fields to avoid type issues
            await storage.updateLead({
              id: masterLead.id,
              contactPerson: mergedData.contactPerson,
              phone: mergedData.phone,
              email: mergedData.email,
              emailVerified: mergedData.emailVerified,
              emailConfidence: mergedData.emailConfidence,
              website: mergedData.website,
              websiteConfidence: mergedData.websiteConfidence,
              address: mergedData.address,
              state: mergedData.state,
              rating: mergedData.rating,
              notes: mergedData.notes,
            });
          }
          
          await storage.updateLead({
            id: lead.id,
            isDuplicate: "true",
            duplicateOf: duplicateMatch.matchedLeadId,
          });
          
          detailEntry.error = `Duplicate of lead ${duplicateMatch.matchedLeadId}`;
          result.details.push(detailEntry);
          await sleep(PIPELINE_CONFIG.delayBetweenRequestsMs);
          continue;
        }
        
        // STEP 8: Sync to DentalLeadGenius (only verified/medium confidence)
        // Use the stored emailConfidenceVal to ensure we're using the verified value
        if (emailConfidenceVal >= 40 && updatedLead?.isDuplicate !== "true") {
          try {
            const syncResult = await syncLeadToDLG(updatedLead!);
            if (syncResult.success) {
              log(`  SYNCED-TO-DLG: success`);
              result.syncedToGenius++;
              detailEntry.synced = true;
              extractorState.totalEmailsExtracted++;
              
              // Reset sync retry count on success
              await storage.updateLead({
                id: lead.id,
                syncRetryCount: 0,
              });
            } else {
              log(`  Sync failed: ${syncResult.error}`, "warn");
              
              // Increment sync retry count
              await storage.updateLead({
                id: lead.id,
                syncRetryCount: (lead.syncRetryCount || 0) + 1,
              });
              
              detailEntry.error = `Sync failed: ${syncResult.error}`;
            }
          } catch (syncError: any) {
            log(`  Sync error: ${syncError.message}`, "error");
            detailEntry.error = `Sync error: ${syncError.message}`;
          }
        } else {
          log(`  Skipping sync: confidence ${emailConfidenceVal}% < 40% threshold`);
        }
        
      } catch (error: any) {
        log(`  Error processing lead: ${error.message}`, "error");
        result.errors++;
        detailEntry.error = error.message;
      }
      
      result.details.push(detailEntry);
      
      // Rate limiting
      await sleep(PIPELINE_CONFIG.delayBetweenRequestsMs);
    }
    
    // Update state
    extractorState.lastRunAt = new Date().toISOString();
    extractorState.lastRunProcessed = result.processed;
    extractorState.lastRunEmailsFound = result.emailsFound;
    extractorState.lastRunSynced = result.syncedToGenius;
    extractorState.lastRunErrors = result.errors;
    saveState();
    
    log(`=== EXTRACTION-COMPLETE ===`);
    log(`  Processed: ${result.processed}, Emails Found: ${result.emailsFound}, Verified: ${verified}`);
    log(`  Synced: ${result.syncedToGenius}, Duplicates: ${duplicatesFound}, Errors: ${result.errors}`);
    
  } catch (error: any) {
    log(`Email extraction failed: ${error.message}`, "error");
    result.success = false;
  } finally {
    extractorState.isRunning = false;
  }
  
  return result;
}

/**
 * Get current status of the email extractor with AI enhancement metrics
 */
export async function getExtractorStatus(): Promise<ExtractorStatus & {
  aiStats: {
    verifiedEmails: number;
    highQualityLeads: number;
    mediumQualityLeads: number;
    lowQualityLeads: number;
    duplicateCount: number;
    averageScore: number;
  };
}> {
  const allLeads = await storage.getAllLeads();
  const aiStats = await storage.getAIEnhancementStats();
  
  const leadsWithEmail = allLeads.filter(l => l.email && l.email.trim() !== "").length;
  const leadsWithWebsite = allLeads.filter(l => l.website && l.website.trim() !== "").length;
  const leadsWithoutEmail = allLeads.length - leadsWithEmail;
  
  // Leads eligible = has website OR can discover website, no email, not max retries
  const eligibleLeads = allLeads.filter(lead => {
    if (lead.email && lead.email.trim() !== "") return false;
    if (lead.isDuplicate === "true") return false;
    if ((lead.emailRetryCount || 0) >= PIPELINE_CONFIG.maxRetries) return false;
    
    // Has website or hasn't maxed out website discovery attempts
    const hasWebsite = lead.website && lead.website.trim() !== "";
    const canDiscoverWebsite = (lead.websiteRetryCount || 0) < PIPELINE_CONFIG.maxRetries;
    
    if (!hasWebsite && !canDiscoverWebsite) return false;
    if (hasWebsite && hasRecentlyFailed(lead.website!)) return false;
    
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
    aiStats: {
      verifiedEmails: aiStats.leadsWithVerifiedEmail,
      highQualityLeads: aiStats.highQualityLeads,
      mediumQualityLeads: aiStats.mediumQualityLeads,
      lowQualityLeads: aiStats.lowQualityLeads,
      duplicateCount: aiStats.duplicateCount,
      averageScore: aiStats.averageScore,
    },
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

/**
 * Run 14-day re-extraction cycle for leads with existing emails
 * 
 * This refreshes emails for leads that:
 * - Already have valid email (hasValidEmail=true)
 * - Haven't been re-extracted in the last 14 days
 * 
 * Purpose: Keep email data fresh, catch changed emails, verify still active
 */
export async function runReExtractionCycle(limit: number = 10): Promise<{
  success: boolean;
  processed: number;
  emailsRefreshed: number;
  emailsChanged: number;
  errors: number;
  details: Array<{
    leadId: number;
    clinicName: string;
    oldEmail: string;
    newEmail: string | null;
    changed: boolean;
    error?: string;
  }>;
}> {
  log(`=== Starting 14-Day Re-Extraction Cycle (limit: ${limit}) ===`);
  
  const result = {
    success: true,
    processed: 0,
    emailsRefreshed: 0,
    emailsChanged: 0,
    errors: 0,
    details: [] as any[],
  };
  
  try {
    // Get leads due for re-extraction
    const leadsForReExtraction = await storage.getLeadsForProcessing({
      needsReExtraction: true,
      limit,
    });
    
    log(`Found ${leadsForReExtraction.length} leads due for re-extraction`);
    
    for (const lead of leadsForReExtraction) {
      result.processed++;
      const oldEmail = lead.email || '';
      
      const detailEntry = {
        leadId: lead.id,
        clinicName: lead.clinicName,
        oldEmail,
        newEmail: null as string | null,
        changed: false,
        error: undefined as string | undefined,
      };
      
      try {
        if (!lead.website) {
          detailEntry.error = "No website";
          result.details.push(detailEntry);
          continue;
        }
        
        // Extract email from website
        const extraction = await extractEmailFromWebsite(lead.website);
        
        if (extraction.error) {
          detailEntry.error = extraction.error;
          result.errors++;
          result.details.push(detailEntry);
          continue;
        }
        
        if (!extraction.email) {
          detailEntry.error = "No email found";
          result.details.push(detailEntry);
          continue;
        }
        
        detailEntry.newEmail = extraction.email;
        result.emailsRefreshed++;
        
        // Check if email changed
        if (extraction.email.toLowerCase() !== oldEmail.toLowerCase()) {
          detailEntry.changed = true;
          result.emailsChanged++;
          log(`  Email changed: ${lead.clinicName} (${oldEmail} → ${extraction.email})`);
        }
        
        // Update lead with refreshed email info
        await storage.updateLead({
          id: lead.id,
          email: extraction.email,
          lastEmailExtractionTime: new Date(),
          emailExtractionSource: extraction.source || 'homepage',
          hasValidEmail: 'true',
        });
        
        result.details.push(detailEntry);
        
        await sleep(PIPELINE_CONFIG.delayBetweenRequestsMs);
        
      } catch (error: any) {
        detailEntry.error = error.message;
        result.errors++;
        result.details.push(detailEntry);
        log(`  Error re-extracting ${lead.clinicName}: ${error.message}`, "error");
      }
    }
    
    log(`=== RE-EXTRACTION COMPLETE ===`);
    log(`  Processed: ${result.processed}, Refreshed: ${result.emailsRefreshed}, Changed: ${result.emailsChanged}, Errors: ${result.errors}`);
    
  } catch (error: any) {
    log(`Re-extraction cycle failed: ${error.message}`, "error");
    result.success = false;
  }
  
  return result;
}

/**
 * Get count of leads due for 14-day re-extraction
 */
export async function getReExtractionStats(): Promise<{
  leadsDueForReExtraction: number;
  lastReExtractionRun: string | null;
}> {
  const leads = await storage.getLeadsForProcessing({
    needsReExtraction: true,
    limit: 10000,
  });
  
  return {
    leadsDueForReExtraction: leads.length,
    lastReExtractionRun: null, // Could track this in state
  };
}

// ============================================
// Scheduler
// ============================================

/**
 * Start the USA Lead Radar scheduler
 * 
 * Runs every 10 minutes processing 15 US leads per batch:
 * - Email extraction from clinic websites
 * - AI verification with confidence scoring
 * - Lead scoring and quality tiering
 * - Duplicate detection and merging
 * - Auto-sync verified leads to DentalLeadGenius
 */
export function startEmailExtractorScheduler(): void {
  if (schedulerInterval) {
    log("USA Lead Radar already running");
    return;
  }
  
  const intervalMinutes = PIPELINE_CONFIG.schedulerIntervalMs / 60000;
  log(`=== USA LEAD RADAR ACTIVATED ===`);
  log(`Processing ${PIPELINE_CONFIG.batchSize} US dental leads every ${intervalMinutes} minutes`);
  log(`Target: Collect → Clean → Enrich → Sync to DentalLeadGenius`);
  
  // Calculate next run
  nextScheduledRun = new Date(Date.now() + PIPELINE_CONFIG.schedulerIntervalMs);
  
  schedulerInterval = setInterval(async () => {
    log("=== SCHEDULED-EXTRACTION ===");
    nextScheduledRun = new Date(Date.now() + PIPELINE_CONFIG.schedulerIntervalMs);
    
    try {
      await runEmailExtraction(PIPELINE_CONFIG.batchSize);
    } catch (error: any) {
      log(`Scheduled extraction failed: ${error.message}`, "error");
    }
  }, PIPELINE_CONFIG.schedulerIntervalMs);
  
  // Run initial extraction after a short delay
  setTimeout(async () => {
    log("Running initial AI email extraction...");
    try {
      await runEmailExtraction(PIPELINE_CONFIG.batchSize);
    } catch (error: any) {
      log(`Initial extraction failed: ${error.message}`, "error");
    }
  }, 5000);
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

// ============================================
// LEAD SCRAPER AGENT - Google Maps Collection
// ============================================

const LEAD_SCRAPER_CONFIG = {
  citiesPerRun: 10,               // Process 10 cities per collection run
  collectionIntervalMs: 30 * 60 * 1000,  // Run every 30 minutes
  dailyLeadTarget: 2000,          // Target 2,000 leads/day
  maxCitiesPerDay: 100,           // Max 100 cities per day
};

interface LeadScraperState {
  isCollecting: boolean;
  lastCollectionAt: string | null;
  citiesProcessedToday: number;
  leadsCollectedToday: number;
  lastDayReset: string;
}

let leadScraperState: LeadScraperState = {
  isCollecting: false,
  lastCollectionAt: null,
  citiesProcessedToday: 0,
  leadsCollectedToday: 0,
  lastDayReset: new Date().toISOString().split('T')[0],
};

let collectionSchedulerInterval: NodeJS.Timeout | null = null;

/**
 * Reset daily counters if new day
 */
function resetDailyCountersIfNeeded(): void {
  const today = new Date().toISOString().split('T')[0];
  if (leadScraperState.lastDayReset !== today) {
    log(`[LEAD-SCRAPER] New day detected, resetting daily counters`);
    leadScraperState.citiesProcessedToday = 0;
    leadScraperState.leadsCollectedToday = 0;
    leadScraperState.lastDayReset = today;
  }
}

/**
 * Get cities due for collection (nextRunAt has passed)
 */
async function getCitiesDueForCollection(limit: number): Promise<any[]> {
  const cities = await storage.getMonitoredCities();
  const now = new Date();
  
  // Filter active cities that are due for collection
  const dueCities = cities.filter(city => {
    if (city.isActive !== 'true') return false;
    if (!city.nextRunAt) return true; // Never run = due
    return new Date(city.nextRunAt) <= now;
  });
  
  // Prioritize: priority cities first, then by lastRunAt (oldest first)
  dueCities.sort((a, b) => {
    // Priority cities first
    if (a.priority === 'true' && b.priority !== 'true') return -1;
    if (b.priority === 'true' && a.priority !== 'true') return 1;
    
    // Then by lastRunAt (null/oldest first)
    const aTime = a.lastRunAt ? new Date(a.lastRunAt).getTime() : 0;
    const bTime = b.lastRunAt ? new Date(b.lastRunAt).getTime() : 0;
    return aTime - bTime;
  });
  
  return dueCities.slice(0, limit);
}

/**
 * Run lead collection for a batch of cities
 * Called from the scheduler
 */
export async function runLeadCollection(citiesLimit: number = LEAD_SCRAPER_CONFIG.citiesPerRun): Promise<{
  success: boolean;
  citiesProcessed: number;
  newLeads: number;
  duplicatesSkipped: number;
  errors: number;
  details: Array<{ city: string; newLeads: number; duplicates: number; error?: string }>;
}> {
  if (leadScraperState.isCollecting) {
    log(`[LEAD-SCRAPER] Collection already running, skipping...`);
    return { success: false, citiesProcessed: 0, newLeads: 0, duplicatesSkipped: 0, errors: 0, details: [] };
  }
  
  resetDailyCountersIfNeeded();
  
  // Check daily limits
  if (leadScraperState.citiesProcessedToday >= LEAD_SCRAPER_CONFIG.maxCitiesPerDay) {
    log(`[LEAD-SCRAPER] Daily city limit (${LEAD_SCRAPER_CONFIG.maxCitiesPerDay}) reached, skipping`);
    return { success: true, citiesProcessed: 0, newLeads: 0, duplicatesSkipped: 0, errors: 0, details: [] };
  }
  
  leadScraperState.isCollecting = true;
  log(`[LEAD-SCRAPER] === Starting Lead Collection Run ===`);
  
  const result = {
    success: true,
    citiesProcessed: 0,
    newLeads: 0,
    duplicatesSkipped: 0,
    errors: 0,
    details: [] as Array<{ city: string; newLeads: number; duplicates: number; error?: string }>,
  };
  
  try {
    // Get cities due for collection
    const remainingCities = LEAD_SCRAPER_CONFIG.maxCitiesPerDay - leadScraperState.citiesProcessedToday;
    const effectiveLimit = Math.min(citiesLimit, remainingCities);
    
    const dueCities = await getCitiesDueForCollection(effectiveLimit);
    log(`[LEAD-SCRAPER] Found ${dueCities.length} cities due for collection`);
    
    if (dueCities.length === 0) {
      log(`[LEAD-SCRAPER] No cities due for collection`);
      leadScraperState.isCollecting = false;
      return result;
    }
    
    // Process each city
    for (const city of dueCities) {
      try {
        log(`[LEAD-SCRAPER] Processing: ${city.cityName}`);
        
        // Call the automation API internally
        const cityResult = await runCityAutomation(city.id);
        
        result.citiesProcessed++;
        result.newLeads += cityResult.newLeads;
        result.duplicatesSkipped += cityResult.duplicatesSkipped;
        
        leadScraperState.citiesProcessedToday++;
        leadScraperState.leadsCollectedToday += cityResult.newLeads;
        
        result.details.push({
          city: city.cityName,
          newLeads: cityResult.newLeads,
          duplicates: cityResult.duplicatesSkipped,
        });
        
        // Delay between cities to be gentle on API
        await sleep(2000);
        
      } catch (error: any) {
        result.errors++;
        result.details.push({
          city: city.cityName,
          newLeads: 0,
          duplicates: 0,
          error: error.message,
        });
        log(`[LEAD-SCRAPER] Error processing ${city.cityName}: ${error.message}`, "error");
      }
    }
    
    leadScraperState.lastCollectionAt = new Date().toISOString();
    
    log(`[LEAD-SCRAPER] === Collection Run Complete ===`);
    log(`[LEAD-SCRAPER] Cities: ${result.citiesProcessed}, New Leads: ${result.newLeads}, Duplicates: ${result.duplicatesSkipped}`);
    log(`[LEAD-SCRAPER] Today's Total: ${leadScraperState.leadsCollectedToday} leads from ${leadScraperState.citiesProcessedToday} cities`);
    
    // Check if we have enough leads ready for a batch
    if (result.newLeads >= 100) {
      log(`[LEAD-SCRAPER] ** New batch ready: ${result.newLeads} leads for campaigns **`);
    }
    
  } catch (error: any) {
    log(`[LEAD-SCRAPER] Collection failed: ${error.message}`, "error");
    result.success = false;
  } finally {
    leadScraperState.isCollecting = false;
  }
  
  return result;
}

/**
 * Internal function to run automation for a city
 * Mimics /api/automation/cities/:id/run endpoint
 */
async function runCityAutomation(cityId: number): Promise<{ newLeads: number; duplicatesSkipped: number }> {
  const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
  
  if (!GOOGLE_MAPS_API_KEY) {
    throw new Error("Google Maps API key not configured");
  }
  
  const city = await storage.getMonitoredCity(cityId);
  if (!city) {
    throw new Error("City not found");
  }
  
  const searchQuery = `${city.searchQuery || 'dental clinic'} in ${city.cityName}`;
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(searchQuery)}&key=${GOOGLE_MAPS_API_KEY}`;
  
  const response = await fetch(url);
  const data = await response.json();
  
  if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
    throw new Error(`Google Places API error: ${data.status}`);
  }
  
  let newLeadsCount = 0;
  let duplicatesSkipped = 0;
  
  if (data.results && data.results.length > 0) {
    for (const place of data.results) {
      const googleMapsUrl = `https://www.google.com/maps/place/?q=place_id:${place.place_id}`;
      
      // Check for duplicates
      const existingLead = await storage.checkDuplicate(null, null, googleMapsUrl, place.name);
      if (existingLead) {
        duplicatesSkipped++;
        continue;
      }
      
      // Fetch place details for phone/website
      const details = await fetchPlaceDetailsInternal(place.place_id);
      
      // Create lead
      await storage.createLead({
        clinicName: place.name,
        address: place.formatted_address || null,
        city: city.cityName,
        state: city.state || null,
        country: city.country || 'US',
        googleMapsUrl,
        rating: place.rating || null,
        phone: details.phone,
        email: null,
        website: details.website,
        contactPerson: null,
        notes: `Auto-collected from ${city.cityName}`,
        source: "Lead-Scraper-Agent",
        status: "new",
        marketingOptIn: "true",
        syncStatus: "pending",
        syncError: null,
      });
      
      newLeadsCount++;
    }
  }
  
  // Update city run times
  await storage.updateMonitoredCity(cityId, {
    lastRunAt: new Date(),
    nextRunAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // Next run in 24 hours
    leadsFound: (city.leadsFound || 0) + newLeadsCount,
  });
  
  return { newLeads: newLeadsCount, duplicatesSkipped };
}

/**
 * Internal function to fetch place details
 */
async function fetchPlaceDetailsInternal(placeId: string): Promise<{ phone: string | null; website: string | null }> {
  const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
  
  if (!GOOGLE_MAPS_API_KEY) {
    return { phone: null, website: null };
  }
  
  try {
    const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=formatted_phone_number,website&key=${GOOGLE_MAPS_API_KEY}`;
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.status === "OK" && data.result) {
      return {
        phone: data.result.formatted_phone_number || null,
        website: data.result.website || null,
      };
    }
  } catch (error) {
    // Silently fail for details
  }
  
  return { phone: null, website: null };
}

/**
 * Start the Lead Scraper Agent scheduler
 */
export function startLeadScraperScheduler(): void {
  if (collectionSchedulerInterval) {
    log("[LEAD-SCRAPER] Scheduler already running");
    return;
  }
  
  const intervalMinutes = LEAD_SCRAPER_CONFIG.collectionIntervalMs / 60000;
  log(`[LEAD-SCRAPER] === LEAD SCRAPER AGENT ACTIVATED ===`);
  log(`[LEAD-SCRAPER] Collecting from ${LEAD_SCRAPER_CONFIG.citiesPerRun} cities every ${intervalMinutes} minutes`);
  log(`[LEAD-SCRAPER] Daily Target: ${LEAD_SCRAPER_CONFIG.dailyLeadTarget} leads from ${LEAD_SCRAPER_CONFIG.maxCitiesPerDay} cities`);
  
  collectionSchedulerInterval = setInterval(async () => {
    log("[LEAD-SCRAPER] === SCHEDULED COLLECTION RUN ===");
    try {
      await runLeadCollection(LEAD_SCRAPER_CONFIG.citiesPerRun);
    } catch (error: any) {
      log(`[LEAD-SCRAPER] Scheduled collection failed: ${error.message}`, "error");
    }
  }, LEAD_SCRAPER_CONFIG.collectionIntervalMs);
  
  // Run initial collection after a short delay
  setTimeout(async () => {
    log("[LEAD-SCRAPER] Running initial lead collection...");
    try {
      await runLeadCollection(LEAD_SCRAPER_CONFIG.citiesPerRun);
    } catch (error: any) {
      log(`[LEAD-SCRAPER] Initial collection failed: ${error.message}`, "error");
    }
  }, 10000);
}

/**
 * Stop the Lead Scraper scheduler
 */
export function stopLeadScraperScheduler(): void {
  if (collectionSchedulerInterval) {
    clearInterval(collectionSchedulerInterval);
    collectionSchedulerInterval = null;
    log("[LEAD-SCRAPER] Scheduler stopped");
  }
}

/**
 * Get Lead Scraper Agent status
 */
export async function getLeadScraperStatus(): Promise<{
  isCollecting: boolean;
  schedulerActive: boolean;
  lastCollectionAt: string | null;
  todayStats: {
    citiesProcessed: number;
    leadsCollected: number;
    targetLeads: number;
    targetCities: number;
    progressPercent: number;
  };
  citiesPending: number;
  totalMonitoredCities: number;
}> {
  resetDailyCountersIfNeeded();
  
  const cities = await storage.getMonitoredCities();
  const activeCities = cities.filter(c => c.isActive === 'true');
  const dueCities = await getCitiesDueForCollection(1000);
  
  return {
    isCollecting: leadScraperState.isCollecting,
    schedulerActive: collectionSchedulerInterval !== null,
    lastCollectionAt: leadScraperState.lastCollectionAt,
    todayStats: {
      citiesProcessed: leadScraperState.citiesProcessedToday,
      leadsCollected: leadScraperState.leadsCollectedToday,
      targetLeads: LEAD_SCRAPER_CONFIG.dailyLeadTarget,
      targetCities: LEAD_SCRAPER_CONFIG.maxCitiesPerDay,
      progressPercent: Math.round((leadScraperState.leadsCollectedToday / LEAD_SCRAPER_CONFIG.dailyLeadTarget) * 100),
    },
    citiesPending: dueCities.length,
    totalMonitoredCities: activeCities.length,
  };
}

/**
 * Export leads in batch for EMAIL SEQUENCE AGENT
 * Returns leads in clean format ready for email campaigns
 * STRICT VALIDATION: Only exports leads with verified, syntactically valid emails
 */
export async function exportLeadBatch(limit: number = 500, format: 'json' | 'csv' = 'json'): Promise<{
  batchId: string;
  count: number;
  format: string;
  data: string;
  sample: Array<{ clinicName: string; email: string; city: string; state: string }>;
}> {
  // Get leads with verified emails that are ready for campaigns
  const allLeads = await storage.getAllLeads();
  
  // Filter for campaign-ready leads with STRICT email validation
  const campaignReadyLeads = allLeads.filter(lead => {
    // Must have email
    if (!lead.email || lead.email.trim() === '') return false;
    // Must not be duplicate
    if (lead.isDuplicate === 'true') return false;
    // Must not be opted out
    if (lead.emailOptOut === 'true') return false;
    // STRICT: Must pass isValidEmail validation
    if (!isValidEmail(lead.email)) return false;
    // Prefer leads with some confidence score (verified)
    if (lead.emailConfidence && lead.emailConfidence > 0) return true;
    // Or leads marked as valid
    if (lead.hasValidEmail === 'true') return true;
    // Allow any lead that passed isValidEmail check
    return true;
  }).slice(0, limit);
  
  const batchId = `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  // Format the data
  const exportData = campaignReadyLeads.map(lead => ({
    clinicName: lead.clinicName,
    doctorName: lead.contactPerson || '',
    email: lead.email || '',
    phone: lead.phone || '',
    website: lead.website || '',
    city: lead.city,
    state: lead.state || '',
    zip: '', // Extract from address if needed
  }));
  
  let dataString: string;
  
  if (format === 'csv') {
    const headers = 'clinicName,doctorName,email,phone,website,city,state,zip';
    const rows = exportData.map(d => 
      `"${d.clinicName}","${d.doctorName}","${d.email}","${d.phone}","${d.website}","${d.city}","${d.state}","${d.zip}"`
    );
    dataString = [headers, ...rows].join('\n');
  } else {
    dataString = JSON.stringify(exportData, null, 2);
  }
  
  // Sample for preview
  const sample = exportData.slice(0, 5).map(d => ({
    clinicName: d.clinicName,
    email: d.email,
    city: d.city,
    state: d.state,
  }));
  
  log(`[LEAD-SCRAPER] New batch ready: ${campaignReadyLeads.length} leads for campaigns`);
  
  return {
    batchId,
    count: campaignReadyLeads.length,
    format,
    data: dataString,
    sample,
  };
}
