// helperLeadsToGenius.ts
// HELPER → GENIUS Lead Forwarding Utility
// This file can be used in external HELPER apps to send leads to GENIUS

// Configuration - Update these for your deployment
const GENIUS_IMPORT_URL = process.env.GENIUS_IMPORT_URL || "https://YOUR_DOMAIN.replit.app/api/genius/import-leads";
const IMPORT_API_KEY = process.env.DLG_IMPORT_API_KEY || "REPLACE_WITH_REAL_KEY";

// Lead structure that HELPER should send
export interface ScrapedLead {
  clinicName: string;
  email: string;
  phone?: string;
  city?: string;
  state?: string;
  website?: string;
  country?: string;
}

// Response from GENIUS import API
export interface ImportResponse {
  success: boolean;
  message: string;
  stats: {
    received: number;
    imported: number;
    duplicates: number;
    errors: number;
  };
  importedIds: number[];
}

// Check if GENIUS is online and ready to receive leads
export async function checkGeniusStatus(): Promise<{
  status: string;
  leadsReadyForEmail: number;
  leadsInSequence: number;
  totalLeads: number;
}> {
  const statusUrl = GENIUS_IMPORT_URL.replace('/import-leads', '/status');
  
  const res = await fetch(statusUrl, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
  });
  
  if (!res.ok) {
    throw new Error(`GENIUS status check failed: ${res.status}`);
  }
  
  return res.json();
}

// Send leads from HELPER to GENIUS
export async function sendLeadsToGenius(
  leads: ScrapedLead[], 
  source: string = "helper-scraper"
): Promise<ImportResponse> {
  if (!leads || leads.length === 0) {
    console.log("[HELPER] No leads to send to GENIUS.");
    return {
      success: true,
      message: "No leads to send",
      stats: { received: 0, imported: 0, duplicates: 0, errors: 0 },
      importedIds: [],
    };
  }

  console.log(`[HELPER] Sending ${leads.length} leads to GENIUS...`);

  const payload = {
    source,
    leads,
  };

  const res = await fetch(GENIUS_IMPORT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": IMPORT_API_KEY,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error("[HELPER] GENIUS import failed:", res.status, text);
    throw new Error(`GENIUS import failed: ${res.status} - ${text}`);
  }

  const data: ImportResponse = await res.json();
  console.log("[HELPER] GENIUS import success:", data.message);
  console.log(`[HELPER] Stats: ${data.stats.imported} imported, ${data.stats.duplicates} duplicates, ${data.stats.errors} errors`);
  
  return data;
}

// Batch send with automatic chunking (for large imports)
export async function sendLeadsToGeniusBatched(
  leads: ScrapedLead[],
  source: string = "helper-scraper",
  batchSize: number = 100
): Promise<{
  totalReceived: number;
  totalImported: number;
  totalDuplicates: number;
  totalErrors: number;
  batches: number;
}> {
  const results = {
    totalReceived: leads.length,
    totalImported: 0,
    totalDuplicates: 0,
    totalErrors: 0,
    batches: 0,
  };
  
  for (let i = 0; i < leads.length; i += batchSize) {
    const batch = leads.slice(i, i + batchSize);
    results.batches++;
    
    console.log(`[HELPER] Sending batch ${results.batches} (${batch.length} leads)...`);
    
    try {
      const response = await sendLeadsToGenius(batch, source);
      results.totalImported += response.stats.imported;
      results.totalDuplicates += response.stats.duplicates;
      results.totalErrors += response.stats.errors;
      
      // Small delay between batches to avoid overwhelming GENIUS
      if (i + batchSize < leads.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (error: any) {
      console.error(`[HELPER] Batch ${results.batches} failed:`, error.message);
      results.totalErrors += batch.length;
    }
  }
  
  console.log(`[HELPER] Batched import complete: ${results.totalImported} imported, ${results.totalDuplicates} duplicates, ${results.totalErrors} errors`);
  
  return results;
}

// Example city scraper placeholder (replace with your actual scraping logic)
async function scrapeCityDentists(city: string, state: string): Promise<ScrapedLead[]> {
  // This is a placeholder - replace with your actual Google Maps / API scraping code
  // For example: Google Places API, Puppeteer scraping, CSV import, etc.
  
  console.log(`[HELPER] Scraping dentists for ${city}, ${state}...`);
  
  // Demo lead for testing
  const leads: ScrapedLead[] = [
    {
      clinicName: `${city} Family Dental`,
      email: `info@${city.toLowerCase().replace(/\s+/g, '')}dental.com`,
      phone: "+1-555-123-4567",
      city,
      state,
      website: `https://${city.toLowerCase().replace(/\s+/g, '')}dental.com`,
      country: "USA",
    },
  ];

  return leads;
}

// Run HELPER for a single city
export async function runHelperForCity(city: string, state: string): Promise<ImportResponse> {
  console.log(`[HELPER] Starting collection for ${city}, ${state}...`);
  
  const leads = await scrapeCityDentists(city, state);
  console.log(`[HELPER] Scraped ${leads.length} leads. Sending to GENIUS...`);
  
  const result = await sendLeadsToGenius(leads, `helper-${city.toLowerCase()}`);
  console.log(`[HELPER] Finished ${city}, ${state}.`);
  
  return result;
}

// Run HELPER for multiple cities
export async function runHelperForCities(
  cities: Array<{ city: string; state: string }>
): Promise<{
  totalCities: number;
  totalImported: number;
  totalDuplicates: number;
  totalErrors: number;
}> {
  const results = {
    totalCities: cities.length,
    totalImported: 0,
    totalDuplicates: 0,
    totalErrors: 0,
  };
  
  for (const { city, state } of cities) {
    try {
      const response = await runHelperForCity(city, state);
      results.totalImported += response.stats.imported;
      results.totalDuplicates += response.stats.duplicates;
      results.totalErrors += response.stats.errors;
      
      // Delay between cities to be respectful to APIs
      await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (error: any) {
      console.error(`[HELPER] Failed for ${city}, ${state}:`, error.message);
      results.totalErrors++;
    }
  }
  
  console.log(`[HELPER] Multi-city run complete: ${results.totalCities} cities, ${results.totalImported} imported`);
  
  return results;
}

// Example main function for standalone execution
async function main() {
  // Check GENIUS connectivity first
  try {
    const status = await checkGeniusStatus();
    console.log("[HELPER] GENIUS is online:", status);
  } catch (error: any) {
    console.error("[HELPER] Cannot connect to GENIUS:", error.message);
    return;
  }
  
  // Run for sample cities
  const cities = [
    { city: "Kelowna", state: "BC" },
    { city: "Toronto", state: "ON" },
    { city: "Vancouver", state: "BC" },
  ];
  
  await runHelperForCities(cities);
}

// Uncomment to run standalone:
// main().catch(console.error);

export default {
  sendLeadsToGenius,
  sendLeadsToGeniusBatched,
  checkGeniusStatus,
  runHelperForCity,
  runHelperForCities,
};
