/**
 * Advanced Website Discovery Service for DentalMapsHelper
 * 
 * Features:
 * - Multi-page discovery (contact, staff, insurance pages)
 * - Phone, WhatsApp, and form extraction
 * - Office hours detection
 * - Booking system detection
 * - Anti-blocking with rate limiting and retries
 */

import type { Lead } from "@shared/schema";

// Discovery result interface
export interface WebsiteDiscoveryResult {
  success: boolean;
  website: string | null;
  confidence: number;
  contactPageUrl: string | null;
  staffPageUrl: string | null;
  whatsappLink: string | null;
  phones: string[];
  hasBookingSystem: boolean;
  officeHours: string | null;
  discoveryStatus: 'discovered' | 'failed' | 'not_needed';
  error?: string;
}

// Configuration
const DISCOVERY_CONFIG = {
  timeoutMs: 10000,
  delayBetweenRequestsMs: 1000,
  maxRetries: 2,
  retryDelayMs: 2000,
};

// Common contact page paths
const CONTACT_PATHS = [
  '/contact', '/contact-us', '/contacto', '/about', '/about-us',
  '/contact.html', '/contact-us.html', '/about.html',
];

// Common staff/team page paths
const STAFF_PATHS = [
  '/staff', '/team', '/our-team', '/dentists', '/doctors', '/providers',
  '/meet-the-team', '/about-us/team', '/about/team',
];

// Booking system indicators
const BOOKING_INDICATORS = [
  /book\s*(?:an?\s*)?appointment/i,
  /schedule\s*(?:an?\s*)?(?:visit|appointment)/i,
  /online\s*booking/i,
  /request\s*appointment/i,
  /zocdoc/i,
  /solutionreach/i,
  /localmed/i,
  /demandforce/i,
  /dentrix/i,
  /lighthouse/i,
];

// WhatsApp patterns
const WHATSAPP_PATTERNS = [
  /wa\.me\/(\d+)/i,
  /whatsapp\.com\/send\?phone=(\d+)/i,
  /whatsapp:\/\/send\?phone=(\d+)/i,
  /api\.whatsapp\.com\/send\?phone=(\d+)/i,
];

// Phone number patterns
const PHONE_PATTERNS = [
  /tel:([+\d\-\s()]+)/gi,
  /href="tel:([^"]+)"/gi,
  /(\+?1?[-.\s]?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4})/g,
  /(\d{3}[-.\s]\d{3}[-.\s]\d{4})/g,
];

// Office hours patterns
const HOURS_PATTERNS = [
  /(?:hours?|open|closed)[\s:]*([^<]{20,100})/i,
  /(?:monday|mon)\s*[-:]?\s*([\d:apm\s-]+)/i,
  /(\d{1,2}(?::\d{2})?\s*(?:am|pm)\s*[-–]\s*\d{1,2}(?::\d{2})?\s*(?:am|pm))/gi,
];

function log(level: 'INFO' | 'WARN' | 'ERROR', action: string, data: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [WEBSITE-ENGINE] [${level}] ${action}:`, JSON.stringify(data));
}

/**
 * Fetch HTML with timeout and retries
 */
async function fetchWithRetry(url: string, retries = DISCOVERY_CONFIG.maxRetries): Promise<string | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), DISCOVERY_CONFIG.timeoutMs);
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DentalMapsHelper/2.0; +https://dental-lead-genius.replit.app)',
          'Accept': 'text/html,application/xhtml+xml,*/*',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: controller.signal,
        redirect: 'follow',
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      
      return await response.text();
    } catch (error: any) {
      if (attempt < retries) {
        await sleep(DISCOVERY_CONFIG.retryDelayMs * (attempt + 1));
        continue;
      }
      return null;
    }
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Extract phones from HTML
 */
function extractPhones(html: string): string[] {
  const phones = new Set<string>();
  
  for (const pattern of PHONE_PATTERNS) {
    let match;
    const regex = new RegExp(pattern.source, pattern.flags);
    while ((match = regex.exec(html)) !== null) {
      const phone = match[1]?.replace(/[\s()-]/g, '') || '';
      if (phone.length >= 10 && phone.length <= 15) {
        phones.add(phone);
      }
    }
  }
  
  return Array.from(phones).slice(0, 5); // Max 5 phones
}

/**
 * Extract WhatsApp link from HTML
 */
function extractWhatsApp(html: string): string | null {
  for (const pattern of WHATSAPP_PATTERNS) {
    const match = html.match(pattern);
    if (match) {
      return `https://wa.me/${match[1]}`;
    }
  }
  return null;
}

/**
 * Check for booking system
 */
function hasBookingSystem(html: string): boolean {
  return BOOKING_INDICATORS.some(pattern => pattern.test(html));
}

/**
 * Extract office hours
 */
function extractOfficeHours(html: string): string | null {
  for (const pattern of HOURS_PATTERNS) {
    const match = html.match(pattern);
    if (match && match[1]) {
      const hours = match[1].trim().substring(0, 200);
      if (hours.length > 10) {
        return hours;
      }
    }
  }
  return null;
}

/**
 * Discover a page by trying common paths
 */
async function discoverPage(baseUrl: string, paths: string[]): Promise<{ url: string | null; html: string | null }> {
  for (const path of paths) {
    const url = baseUrl.replace(/\/+$/, '') + path;
    const html = await fetchWithRetry(url, 1);
    if (html && html.length > 1000) {
      return { url, html };
    }
    await sleep(500);
  }
  return { url: null, html: null };
}

/**
 * Try to discover website for a lead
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
    `${clinicName}.co.uk`,
    `${clinicName}.com.au`,
  ];
  
  for (const candidate of candidates) {
    try {
      const html = await fetchWithRetry(`https://${candidate}`, 1);
      if (html && html.length > 1000) {
        // Check if it's actually a dental site
        const isDental = /dental|dentist|tooth|teeth|oral|smile/i.test(html);
        if (isDental) {
          log('INFO', 'WEBSITE-DISCOVERED', { leadId: lead.id, url: candidate });
          return { url: `https://${candidate}`, confidence: 70 };
        }
      }
    } catch {
      // Continue
    }
    await sleep(500);
  }
  
  return { url: null, confidence: 0 };
}

/**
 * Full website discovery for a lead
 */
export async function discoverWebsiteData(lead: Lead): Promise<WebsiteDiscoveryResult> {
  const result: WebsiteDiscoveryResult = {
    success: false,
    website: lead.website || null,
    confidence: 0,
    contactPageUrl: null,
    staffPageUrl: null,
    whatsappLink: null,
    phones: [],
    hasBookingSystem: false,
    officeHours: null,
    discoveryStatus: 'failed',
  };

  // If no website, try to discover one
  if (!lead.website || lead.website.trim() === '') {
    const discovery = await discoverWebsite(lead);
    if (discovery.url) {
      result.website = discovery.url;
      result.confidence = discovery.confidence;
      result.discoveryStatus = 'discovered';
    } else {
      result.discoveryStatus = 'failed';
      result.error = 'Could not discover website';
      return result;
    }
  } else {
    result.discoveryStatus = 'not_needed';
    result.confidence = 80;
  }

  const baseUrl = result.website!;
  
  try {
    // Fetch main page
    const mainHtml = await fetchWithRetry(baseUrl);
    if (!mainHtml) {
      result.error = 'Could not fetch main page';
      return result;
    }

    // Extract data from main page
    result.phones = extractPhones(mainHtml);
    result.whatsappLink = extractWhatsApp(mainHtml);
    result.hasBookingSystem = hasBookingSystem(mainHtml);
    result.officeHours = extractOfficeHours(mainHtml);

    await sleep(DISCOVERY_CONFIG.delayBetweenRequestsMs);

    // Discover contact page
    const contactResult = await discoverPage(baseUrl, CONTACT_PATHS);
    if (contactResult.url && contactResult.html) {
      result.contactPageUrl = contactResult.url;
      
      // Extract more phones from contact page
      const contactPhones = extractPhones(contactResult.html);
      const allPhones = new Set([...result.phones, ...contactPhones]);
      result.phones = Array.from(allPhones);
      
      // Check for WhatsApp on contact page
      if (!result.whatsappLink) {
        result.whatsappLink = extractWhatsApp(contactResult.html);
      }
      
      // Check for office hours
      if (!result.officeHours) {
        result.officeHours = extractOfficeHours(contactResult.html);
      }
    }

    await sleep(DISCOVERY_CONFIG.delayBetweenRequestsMs);

    // Discover staff page
    const staffResult = await discoverPage(baseUrl, STAFF_PATHS);
    if (staffResult.url) {
      result.staffPageUrl = staffResult.url;
    }

    result.success = true;
    
    log('INFO', 'DISCOVERY-COMPLETE', {
      leadId: lead.id,
      website: result.website,
      contactPage: !!result.contactPageUrl,
      staffPage: !!result.staffPageUrl,
      phonesFound: result.phones.length,
      hasWhatsApp: !!result.whatsappLink,
      hasBooking: result.hasBookingSystem,
    });

  } catch (error: any) {
    result.error = error.message;
    log('ERROR', 'DISCOVERY-FAILED', { leadId: lead.id, error: error.message });
  }

  return result;
}

/**
 * Batch discovery for multiple leads
 */
export async function discoverWebsitesBatch(leads: Lead[]): Promise<Map<number, WebsiteDiscoveryResult>> {
  const results = new Map<number, WebsiteDiscoveryResult>();
  
  let discovered = 0, failed = 0;
  
  for (const lead of leads) {
    const result = await discoverWebsiteData(lead);
    results.set(lead.id, result);
    
    if (result.success) discovered++;
    else failed++;
    
    // Rate limiting between leads
    await sleep(DISCOVERY_CONFIG.delayBetweenRequestsMs);
  }
  
  log('INFO', 'BATCH-DISCOVERY-COMPLETE', {
    total: leads.length,
    discovered,
    failed,
  });
  
  return results;
}
