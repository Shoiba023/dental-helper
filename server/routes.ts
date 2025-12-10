import type { Express } from "express";
import { createServer, type Server } from "http";
import fs from "fs";
import path from "path";
import { storage } from "./storage";
import { insertLeadSchema, updateLeadSchema, insertMonitoredCitySchema } from "@shared/schema";
import { z } from "zod";
import { 
  syncLeadToDLG, 
  bulkSyncLeadsToDLG, 
  getSyncStatus, 
  isSyncConfigured, 
  runManualSync, 
  testSyncConnection,
  initializeClinicsFromMonitoredCities,
  getFullSyncStats,
  clearClinicCache,
  getClinicCacheStatus,
  testClinicEndpoints,
  extractUniqueClinicsFromLeads,
  syncClinicsToDLG,
  syncLeadsWithClinics
} from "./sync-service";
import { initializeConfig, getHealthStatus, isPlacesConfigured } from "./config";
import {
  runEmailCampaignCycle,
  getCampaignStats,
  getEligibleLeadsCount,
  getNextEligibleLeadsPreview,
  createCampaign,
  startEmailScheduler,
  stopEmailScheduler,
  isSchedulerRunning,
  getLeadEmailHistory,
  getTwoAgentStatus,
} from "./email-campaign-service";
import {
  runEmailExtraction,
  getExtractorStatus,
  clearFailedWebsites,
  startEmailExtractorScheduler,
  stopEmailExtractorScheduler,
  isExtractorSchedulerRunning,
  runReExtractionCycle,
  getReExtractionStats,
  runLeadCollection,
  startLeadScraperScheduler,
  stopLeadScraperScheduler,
  getLeadScraperStatus,
  exportLeadBatch,
} from "./email-extractor-service";
import { calculatePhase2Score } from "./phase2-scoring";
import { 
  recordEmailOpen, 
  recordClick, 
  recordReply, 
  recordBooking, 
  recordUnsubscribe,
  getLeadTemperature,
  getTemperatureSummary,
  getLeadsByTemperature 
} from "./lead-temperature";
import { getThrottleStatus, resetThrottle } from "./smart-throttling";
import { getDailyReport, logPerformanceSummary, recordHelperActivity, recordGeniusActivity } from "./daily-performance";

// Initialize configuration at startup
const appConfig = initializeConfig();

const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

function logPlaces(level: "info" | "warn" | "error", message: string, data?: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [PLACES-API] [${level.toUpperCase()}]`;
  const dataStr = data ? ` ${JSON.stringify(data)}` : "";
  
  if (level === "error") {
    console.error(`${prefix} ${message}${dataStr}`);
  } else if (level === "warn") {
    console.warn(`${prefix} ${message}${dataStr}`);
  } else {
    console.log(`${prefix} ${message}${dataStr}`);
  }
}

async function fetchPlaceDetails(placeId: string): Promise<{ phone: string | null; website: string | null }> {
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
    return { phone: null, website: null };
  } catch (error) {
    logPlaces("warn", "Failed to fetch place details", { placeId, error: String(error) });
    return { phone: null, website: null };
  }
}

async function runAutomationForCity(cityId: number): Promise<{ newLeads: number; duplicatesSkipped: number; syncedToDLG: boolean; syncError: string | null }> {
  if (!GOOGLE_MAPS_API_KEY) {
    throw new Error("Google Maps API key not configured");
  }

  const city = await storage.getMonitoredCity(cityId);
  if (!city) {
    throw new Error("City not found");
  }

  logPlaces("info", `Starting automation run for city`, { cityId, cityName: city.cityName, searchQuery: city.searchQuery });

  const searchQuery = `${city.searchQuery} in ${city.cityName}`;
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(searchQuery)}&key=${GOOGLE_MAPS_API_KEY}`;
  
  const response = await fetch(url);
  const data = await response.json();
  
  if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
    logPlaces("error", `Google Places API error`, { cityName: city.cityName, status: data.status, errorMessage: data.error_message });
    throw new Error(`Google Places API error: ${data.status}`);
  }

  if (!data.results || data.results.length === 0) {
    logPlaces("info", `No results found for city`, { cityName: city.cityName });
    await storage.updateMonitoredCity(cityId, {
      lastRunAt: new Date(),
      nextRunAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    return { newLeads: 0, duplicatesSkipped: 0, syncedToDLG: false, syncError: null };
  }

  logPlaces("info", `Found ${data.results.length} places from Google Places API`, { cityName: city.cityName });

  let newLeadsCount = 0;
  let duplicatesSkipped = 0;
  const createdLeads: any[] = [];

  for (const place of data.results) {
    const googleMapsUrl = `https://www.google.com/maps/place/?q=place_id:${place.place_id}`;
    
    const existingLead = await storage.checkDuplicate(null, null, googleMapsUrl, place.name);
    if (existingLead) {
      duplicatesSkipped++;
      continue;
    }

    const details = await fetchPlaceDetails(place.place_id);

    const lead = await storage.createLead({
      clinicName: place.name,
      address: place.formatted_address || null,
      city: city.cityName,
      state: null,
      country: city.country || null,
      googleMapsUrl,
      rating: place.rating || null,
      phone: details.phone,
      email: null,
      website: details.website,
      contactPerson: null,
      notes: `Auto-collected from ${city.cityName}`,
      source: "Auto-Collection",
      status: "new",
      marketingOptIn: "true", // All Google Maps leads are opted-in for marketing
      syncStatus: "pending",
      syncError: null,
    });
    createdLeads.push(lead);
    newLeadsCount++;
  }

  await storage.updateMonitoredCity(cityId, {
    lastRunAt: new Date(),
    nextRunAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    leadsFound: (city.leadsFound || 0) + newLeadsCount,
  });

  logPlaces("info", `Automation run completed`, { 
    cityName: city.cityName, 
    newLeads: newLeadsCount, 
    duplicatesSkipped,
    totalResults: data.results.length 
  });

  let syncedToDLG = false;
  let syncError: string | null = null;
  
  if (createdLeads.length > 0 && isSyncConfigured()) {
    try {
      const syncResult = await bulkSyncLeadsToDLG(createdLeads);
      syncedToDLG = syncResult.success;
      if (!syncResult.success) {
        syncError = syncResult.error || "Unknown sync error";
        logPlaces("warn", `Sync to DLG completed with errors after automation`, { 
          cityName: city.cityName,
          error: syncError,
          successCount: syncResult.importedCount || 0
        });
      } else {
        logPlaces("info", `Sync to DLG completed successfully after automation`, { 
          cityName: city.cityName,
          importedCount: syncResult.importedCount,
          updatedCount: syncResult.updatedCount
        });
      }
    } catch (err) {
      syncError = String(err);
      logPlaces("error", `Sync to DLG failed after automation`, { cityName: city.cityName, error: syncError });
    }
  }

  return { newLeads: newLeadsCount, duplicatesSkipped, syncedToDLG, syncError };
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // One-time ZIP export download (temporary endpoint)
  app.get("/download/dental-app-export.zip", async (_req, res) => {
    const zipPath = path.join(process.cwd(), "dental-app-export.zip");
    if (fs.existsSync(zipPath)) {
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", "attachment; filename=dental-app-export.zip");
      fs.createReadStream(zipPath).pipe(res);
    } else {
      res.status(404).json({ error: "ZIP file not found" });
    }
  });

  app.get("/api/config", async (_req, res) => {
    const syncStatus = getSyncStatus();
    res.json({
      hasGoogleApiKey: !!GOOGLE_MAPS_API_KEY,
      syncConfigured: syncStatus.configured,
    });
  });

  // ============================================
  // Health Check Endpoints
  // ============================================
  
  // System health check (Render-compatible)
  app.get("/api/health", async (_req, res) => {
    const health = getHealthStatus();
    res.json({
      ok: true,
      service: "helper",
      version: "1.0.0",
      timestamp: new Date().toISOString(),
      ...health,
    });
  });

  // Sync configuration health check
  app.get("/api/health/sync-config", async (_req, res) => {
    const syncStatus = getSyncStatus();
    res.json({
      timestamp: new Date().toISOString(),
      syncConfigured: syncStatus.configured,
      syncUrl: syncStatus.url ? "SET" : "NOT SET",
      apiKey: isSyncConfigured() ? "SET" : "NOT SET",
      status: syncStatus.configured ? "healthy" : "missing_config",
    });
  });

  // ============================================
  // Sync Status & Control Endpoints
  // ============================================

  // Get sync statistics dashboard
  app.get("/api/sync/status", async (_req, res) => {
    try {
      const stats = await storage.getSyncStats();
      const syncStatus = getSyncStatus();
      
      res.json({
        timestamp: new Date().toISOString(),
        configured: syncStatus.configured,
        ...stats,
      });
    } catch (error) {
      console.error("Error fetching sync status:", error);
      res.status(500).json({ error: "Failed to fetch sync status" });
    }
  });

  // Get unsynced leads
  app.get("/api/sync/unsynced", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const unsyncedLeads = await storage.getUnsyncedLeads(limit);
      
      res.json({
        count: unsyncedLeads.length,
        leads: unsyncedLeads.map(lead => ({
          id: lead.id,
          clinicName: lead.clinicName,
          city: lead.city,
          syncStatus: lead.syncStatus,
          syncError: lead.syncError,
          createdAt: lead.createdAt,
        })),
      });
    } catch (error) {
      console.error("Error fetching unsynced leads:", error);
      res.status(500).json({ error: "Failed to fetch unsynced leads" });
    }
  });

  // Run manual sync batch
  app.post("/api/sync/run-once", async (req, res) => {
    try {
      const batchSize = parseInt(req.body.batchSize as string) || 25;
      const result = await runManualSync(batchSize);
      
      // Return proper HTTP status based on actual success
      // 200 = all synced, 207 = partial success, 502 = all failed
      if (result.success && result.failedCount === 0) {
        res.status(200).json(result);
      } else if (result.syncedCount > 0 && result.failedCount > 0) {
        res.status(207).json(result); // Multi-Status for partial success
      } else if (!result.success || result.failedCount > 0) {
        res.status(502).json(result); // Bad Gateway - upstream sync failed
      } else {
        res.json(result); // Default for no leads to sync
      }
    } catch (error: any) {
      console.error("Error running manual sync:", error);
      res.status(500).json({ 
        success: false, 
        syncedCount: 0,
        failedCount: 0,
        skippedCount: 0,
        message: error.message || "Failed to run sync" 
      });
    }
  });

  // Test sync connection (enhanced diagnostic)
  app.get("/api/sync/test", async (_req, res) => {
    const result = await testSyncConnection();
    const syncStatus = getSyncStatus();
    
    res.json({
      timestamp: new Date().toISOString(),
      configured: syncStatus.configured,
      envVars: {
        DLG_IMPORT_URL: syncStatus.url ? "SET" : "NOT SET",
        DLG_IMPORT_API_KEY: isSyncConfigured() ? "SET" : "NOT SET",
      },
      connectionTest: result,
    });
  });

  // Initialize clinics from monitored cities
  app.post("/api/sync/clinics/init", async (_req, res) => {
    try {
      const result = await initializeClinicsFromMonitoredCities();
      res.json({
        timestamp: new Date().toISOString(),
        ...result,
      });
    } catch (error: any) {
      console.error("Error initializing clinics:", error);
      res.status(500).json({ 
        success: false, 
        clinicsCreated: 0,
        clinicsExisting: 0,
        errors: [error.message || "Failed to initialize clinics"] 
      });
    }
  });

  // Get clinic cache status
  app.get("/api/sync/clinics/cache", async (_req, res) => {
    const cacheStatus = getClinicCacheStatus();
    res.json({
      timestamp: new Date().toISOString(),
      ...cacheStatus,
    });
  });

  // Clear clinic cache
  app.post("/api/sync/clinics/cache/clear", async (_req, res) => {
    clearClinicCache();
    res.json({
      timestamp: new Date().toISOString(),
      message: "Clinic cache cleared",
    });
  });

  // Get full sync stats including clinic info
  app.get("/api/sync/stats", async (_req, res) => {
    try {
      const stats = await getFullSyncStats();
      res.json({
        timestamp: new Date().toISOString(),
        ...stats,
      });
    } catch (error: any) {
      console.error("Error getting sync stats:", error);
      res.status(500).json({ error: error.message || "Failed to get sync stats" });
    }
  });

  // Test clinic endpoints on DentalLeadGenius
  app.post("/api/sync/test-clinics", async (_req, res) => {
    try {
      const result = await testClinicEndpoints();
      res.json({
        timestamp: new Date().toISOString(),
        ...result,
        message: result.available 
          ? "Clinic endpoints are available on DentalLeadGenius"
          : "Clinic endpoints are NOT available on DentalLeadGenius. " + (result.error || "Add /api/external/clinics endpoint."),
      });
    } catch (error: any) {
      console.error("Error testing clinic endpoints:", error);
      res.status(500).json({ error: error.message || "Failed to test clinic endpoints" });
    }
  });

  // Sync clinics to DentalLeadGenius (extract from leads and sync)
  app.post("/api/sync/clinics", async (_req, res) => {
    try {
      // Get all leads to extract unique clinics
      const allLeads = await storage.getAllLeads();
      
      // Extract unique clinics from leads
      const uniqueClinics = extractUniqueClinicsFromLeads(allLeads);
      
      console.log(`[CLINIC-SYNC] Extracted ${uniqueClinics.length} unique clinics from ${allLeads.length} leads`);
      
      // Sync clinics to DentalLeadGenius
      const result = await syncClinicsToDLG(uniqueClinics);
      
      res.json({
        timestamp: new Date().toISOString(),
        success: result.success,
        message: result.success 
          ? `Successfully synced ${result.syncedCount} clinics to DentalLeadGenius`
          : `Clinic sync failed: ${result.error}`,
        summary: {
          totalLeads: allLeads.length,
          uniqueClinics: uniqueClinics.length,
          syncedClinics: result.syncedCount,
        },
        error: result.error,
      });
    } catch (error: any) {
      console.error("Error syncing clinics:", error);
      res.status(500).json({ error: error.message || "Failed to sync clinics" });
    }
  });

  // Sync leads with clinic pre-sync (full pipeline)
  // Rule: Only sync REAL clinics and leads (no test data)
  app.post("/api/sync/full-pipeline", async (req, res) => {
    try {
      const { batchSize = 50 } = req.body;
      const allLeads = await storage.getAllLeads();
      
      // Filter out test/dummy data - only sync REAL clinics
      const { isRealClinicData } = await import("./sync-service");
      const realLeads = allLeads.filter(lead => isRealClinicData(lead));
      const skippedTestLeads = allLeads.length - realLeads.length;
      
      console.log(`[FULL-PIPELINE] Starting sync: ${realLeads.length} real leads (${skippedTestLeads} test leads skipped)`);
      
      // Process in batches
      const results = {
        clinicsSynced: 0,
        clinicsUpdated: 0,
        leadsSynced: 0,
        leadsFailed: 0,
        clinicSyncError: null as string | null,
      };
      
      for (let i = 0; i < realLeads.length; i += batchSize) {
        const batch = realLeads.slice(i, i + batchSize);
        console.log(`[FULL-PIPELINE] Processing batch ${Math.floor(i / batchSize) + 1} (${batch.length} leads)`);
        
        const batchResult = await syncLeadsWithClinics(batch);
        
        results.clinicsSynced += batchResult.clinicSync.syncedCount;
        results.leadsSynced += batchResult.leadSync.syncedLeadIds.length;
        results.leadsFailed += batchResult.leadSync.failedLeadIds.length;
        
        if (batchResult.clinicSync.error && !results.clinicSyncError) {
          results.clinicSyncError = batchResult.clinicSync.error;
        }
      }
      
      // Confirmation message format: "X clinics updated, Y leads synced."
      const confirmationMessage = `${results.clinicsSynced} clinics updated, ${results.leadsSynced} leads synced.`;
      console.log(`[FULL-PIPELINE] ${confirmationMessage}`);
      
      res.json({
        timestamp: new Date().toISOString(),
        success: results.leadsFailed === 0,
        message: confirmationMessage,
        summary: {
          totalLeads: allLeads.length,
          realLeads: realLeads.length,
          skippedTestLeads: skippedTestLeads,
          clinicsSynced: results.clinicsSynced,
          leadsSynced: results.leadsSynced,
          leadsFailed: results.leadsFailed,
          clinicSyncError: results.clinicSyncError,
        },
      });
    } catch (error: any) {
      console.error("Error in full sync pipeline:", error);
      res.status(500).json({ error: error.message || "Failed to run full sync pipeline" });
    }
  });

  // DEPRECATED: Test lead generation is disabled
  // Rule: Never generate test clinics - only sync REAL data
  app.post("/api/sync/reset-and-test", async (_req, res) => {
    res.status(400).json({
      error: "Test lead generation is disabled",
      message: "DentalMapsHelper only syncs REAL clinic data. Test/dummy leads are not allowed.",
      suggestion: "Use the automation dashboard to collect real clinics from Google Maps.",
    });
    return;
    
    // Original code disabled below - kept for reference
    /*
    try {
      const { count = 5 } = req.body;
      const testLeadCount = Math.min(Math.max(1, count), 20); // 1-20 leads

      // Generate fresh test leads with marketingOptIn = true
      const testLeads = [];
      const cities = ["Calgary", "Edmonton", "Vancouver", "Toronto", "Montreal"];
      const states = ["AB", "AB", "BC", "ON", "QC"];

      for (let i = 0; i < testLeadCount; i++) {
        const cityIndex = i % cities.length;
        const timestamp = Date.now();
        const uniqueId = `test-${timestamp}-${i}`;
        
        const leadData = {
          clinicName: `Test Dental Clinic ${uniqueId}`,
          contactPerson: `Dr. Test ${i + 1}`,
          phone: `(555) 000-${String(i + 1).padStart(4, "0")}`,
          email: `test${i + 1}@testdental-${timestamp}.com`,
          website: `https://testdental-${uniqueId}.com`,
          address: `${100 + i} Test Street`,
          city: cities[cityIndex],
          state: states[cityIndex],
          country: "Canada",
          googleMapsUrl: `https://www.google.com/maps/place/?q=place_id:test_${uniqueId}`,
          rating: 4.5 + (i % 5) * 0.1,
          notes: `Fresh test lead #${i + 1} - marketingOptIn=true`,
          source: "Test-Sync",
          status: "new",
          marketingOptIn: "true",
          syncStatus: "pending",
        };

        const lead = await storage.createLead(leadData);
        testLeads.push(lead);
      }
      // ... rest of deprecated code omitted
    */
  });

  // Force re-sync ALL leads to DentalLeadGenius (for sponsorship/campaign enrollment)
  app.post("/api/sync/force-resync-all", async (req, res) => {
    try {
      const { batchSize = 50 } = req.body;
      const allLeads = await storage.getAllLeads();
      
      console.log(`[FORCE-RESYNC] Starting force resync of ${allLeads.length} leads`);

      let syncedCount = 0;
      let failedCount = 0;
      const errors: { id: number; clinicName: string; error: string }[] = [];

      // Process in batches to avoid overwhelming the API
      for (let i = 0; i < allLeads.length; i += batchSize) {
        const batch = allLeads.slice(i, i + batchSize);
        console.log(`[FORCE-RESYNC] Processing batch ${Math.floor(i / batchSize) + 1} (${batch.length} leads)`);
        
        for (const lead of batch) {
          // Force resync by passing forceSync=true
          const result = await syncLeadToDLG(lead, true);
          
          if (result.success) {
            syncedCount++;
          } else {
            failedCount++;
            errors.push({
              id: lead.id,
              clinicName: lead.clinicName,
              error: result.error || "Unknown error",
            });
          }
        }
      }

      console.log(`[FORCE-RESYNC] Completed: ${syncedCount} synced, ${failedCount} failed`);

      // Test clinic endpoints status
      const clinicTest = await testClinicEndpoints();

      res.json({
        timestamp: new Date().toISOString(),
        success: failedCount === 0,
        message: `Force resync completed: ${syncedCount} leads synced, ${failedCount} failed`,
        summary: {
          totalLeads: allLeads.length,
          syncedCount,
          failedCount,
          clinicMappingActive: clinicTest.available,
        },
        errors: errors.slice(0, 10), // First 10 errors for debugging
      });
    } catch (error: any) {
      console.error("Error in force-resync-all:", error);
      res.status(500).json({ error: error.message || "Failed to force resync all leads" });
    }
  });

  app.get("/api/leads", async (req, res) => {
    try {
      const city = req.query.city as string | undefined;
      const search = req.query.search as string | undefined;
      const status = req.query.status as string | undefined;
      
      const leads = await storage.getAllLeads({ city, search, status });
      res.json(leads);
    } catch (error) {
      console.error("Error fetching leads:", error);
      res.status(500).json({ error: "Failed to fetch leads" });
    }
  });

  app.get("/api/leads/export.csv", async (_req, res) => {
    try {
      const leads = await storage.getAllLeads();
      
      const headers = [
        "Clinic Name",
        "Contact Person", 
        "Phone",
        "Email",
        "Website",
        "Address",
        "City",
        "Country",
        "Google Maps URL",
        "Rating",
        "Notes",
        "Source",
        "Status",
        "Created At"
      ];
      
      const escapeCSV = (value: any): string => {
        if (value === null || value === undefined) return "";
        const str = String(value);
        if (str.includes(",") || str.includes('"') || str.includes("\n")) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };
      
      const rows = leads.map(lead => [
        escapeCSV(lead.clinicName),
        escapeCSV(lead.contactPerson),
        escapeCSV(lead.phone),
        escapeCSV(lead.email),
        escapeCSV(lead.website),
        escapeCSV(lead.address),
        escapeCSV(lead.city),
        escapeCSV(lead.country),
        escapeCSV(lead.googleMapsUrl),
        escapeCSV(lead.rating),
        escapeCSV(lead.notes),
        escapeCSV(lead.source),
        escapeCSV(lead.status),
        escapeCSV(lead.createdAt ? new Date(lead.createdAt).toISOString() : ""),
      ].join(","));
      
      const csv = [headers.join(","), ...rows].join("\n");
      
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", "attachment; filename=dental-leads.csv");
      res.send(csv);
    } catch (error) {
      console.error("Error exporting leads:", error);
      res.status(500).json({ error: "Failed to export leads" });
    }
  });

  app.get("/api/leads/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid lead ID" });
      }
      
      const lead = await storage.getLead(id);
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }
      res.json(lead);
    } catch (error) {
      console.error("Error fetching lead:", error);
      res.status(500).json({ error: "Failed to fetch lead" });
    }
  });

  app.post("/api/leads", async (req, res) => {
    try {
      const validatedData = insertLeadSchema.parse(req.body);
      const lead = await storage.createLead(validatedData);
      
      // Fire-and-forget sync - don't block the response
      if (isSyncConfigured()) {
        syncLeadToDLG(lead).catch((err) => {
          console.warn("Background sync to DentalLeadGenius failed:", err.message || err);
        });
      }
      
      res.status(201).json(lead);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ 
          error: "Validation failed", 
          details: error.errors 
        });
      } else {
        console.error("Error creating lead:", error);
        res.status(500).json({ error: "Failed to create lead" });
      }
    }
  });

  app.put("/api/leads/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid lead ID" });
      }

      const validatedData = updateLeadSchema.parse({ ...req.body, id });
      const lead = await storage.updateLead(validatedData);
      
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }
      
      // Fire-and-forget sync - don't block the response
      if (isSyncConfigured()) {
        syncLeadToDLG(lead).catch((err) => {
          console.warn("Background sync to DentalLeadGenius failed:", err.message || err);
        });
      }
      
      res.json(lead);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ 
          error: "Validation failed", 
          details: error.errors 
        });
      } else {
        console.error("Error updating lead:", error);
        res.status(500).json({ error: "Failed to update lead" });
      }
    }
  });

  app.delete("/api/leads/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid lead ID" });
      }

      const deleted = await storage.deleteLead(id);
      if (!deleted) {
        return res.status(404).json({ error: "Lead not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting lead:", error);
      res.status(500).json({ error: "Failed to delete lead" });
    }
  });

  app.post("/api/leads/check-duplicate", async (req, res) => {
    try {
      const { phone, website, googleMapsUrl } = req.body;
      const duplicate = await storage.checkDuplicate(phone, website, googleMapsUrl);
      res.json({ isDuplicate: !!duplicate, existingLead: duplicate || null });
    } catch (error) {
      console.error("Error checking duplicate:", error);
      res.status(500).json({ error: "Failed to check duplicate" });
    }
  });

  app.post("/api/import/google-places", async (req, res) => {
    if (!GOOGLE_MAPS_API_KEY) {
      return res.status(400).json({ 
        error: "Google Maps API key not configured" 
      });
    }

    try {
      const { query, city, country } = req.body;
      
      if (!query || !city) {
        return res.status(400).json({ 
          error: "Query and city are required" 
        });
      }

      logPlaces("info", `Starting manual Places import`, { query, city, country: country || "not specified" });

      const searchQuery = `${query} in ${city}`;
      const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(searchQuery)}&key=${GOOGLE_MAPS_API_KEY}`;
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
        logPlaces("error", `Google Places API error`, { status: data.status, errorMessage: data.error_message });
        return res.status(500).json({ 
          error: `Google Places API error: ${data.status}` 
        });
      }

      if (!data.results || data.results.length === 0) {
        logPlaces("info", `No results found`, { query, city });
        return res.json({ count: 0, message: "No results found", syncedToDLG: false });
      }

      logPlaces("info", `Found ${data.results.length} places`, { query, city });

      const leadsToCreate: any[] = [];
      for (const place of data.results) {
        const details = await fetchPlaceDetails(place.place_id);
        
        leadsToCreate.push({
          clinicName: place.name,
          address: place.formatted_address || null,
          city: city,
          country: country || null,
          googleMapsUrl: `https://www.google.com/maps/place/?q=place_id:${place.place_id}`,
          rating: place.rating || null,
          phone: details.phone,
          email: null,
          website: details.website,
          contactPerson: null,
          notes: null,
          source: "Google Places API",
        });
      }

      const createdLeads = await storage.createManyLeads(leadsToCreate);
      
      logPlaces("info", `Import completed`, { 
        totalResults: data.results.length,
        savedCount: createdLeads.length,
        city 
      });

      let syncedToDLG = false;
      let syncError: string | null = null;
      
      if (createdLeads.length > 0 && isSyncConfigured()) {
        try {
          const syncResult = await bulkSyncLeadsToDLG(createdLeads);
          syncedToDLG = syncResult.success;
          if (!syncResult.success) {
            syncError = syncResult.error || "Unknown sync error";
            logPlaces("warn", `Sync to DLG completed with errors after import`, { 
              city,
              error: syncError,
              successCount: syncResult.importedCount || 0
            });
          } else {
            logPlaces("info", `Sync to DLG completed successfully after import`, { 
              city,
              importedCount: syncResult.importedCount,
              updatedCount: syncResult.updatedCount
            });
          }
        } catch (err) {
          syncError = String(err);
          logPlaces("error", `Sync to DLG failed after import`, { city, error: syncError });
        }
      }
      
      res.json({ 
        count: createdLeads.length, 
        message: `Successfully imported ${createdLeads.length} leads`,
        syncedToDLG,
        syncError,
      });
    } catch (error) {
      logPlaces("error", `Import failed`, { error: String(error) });
      res.status(500).json({ error: "Failed to import from Google Places" });
    }
  });

  app.get("/api/automation/cities", async (_req, res) => {
    try {
      const cities = await storage.getMonitoredCities();
      res.json(cities);
    } catch (error) {
      console.error("Error fetching monitored cities:", error);
      res.status(500).json({ error: "Failed to fetch monitored cities" });
    }
  });

  app.post("/api/automation/cities", async (req, res) => {
    try {
      const validatedData = insertMonitoredCitySchema.parse(req.body);
      const city = await storage.addMonitoredCity(validatedData);
      res.status(201).json(city);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: "Validation failed", details: error.errors });
      } else {
        console.error("Error adding monitored city:", error);
        res.status(500).json({ error: "Failed to add monitored city" });
      }
    }
  });

  app.delete("/api/automation/cities/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid city ID" });
      }

      const deleted = await storage.removeMonitoredCity(id);
      if (!deleted) {
        return res.status(404).json({ error: "City not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error removing monitored city:", error);
      res.status(500).json({ error: "Failed to remove monitored city" });
    }
  });

  // Bulk add priority cities (only adds if not already present)
  app.post("/api/automation/cities/bulk-add", async (req, res) => {
    try {
      const { cities } = req.body as { cities: Array<{ cityName: string; state: string; country: string; priority: string }> };
      
      if (!cities || !Array.isArray(cities)) {
        return res.status(400).json({ error: "cities array is required" });
      }
      
      const existingCities = await storage.getMonitoredCities();
      const existingCityNames = new Set(existingCities.map(c => c.cityName.toLowerCase()));
      
      let added = 0;
      let skipped = 0;
      const addedCities: string[] = [];
      
      for (const city of cities) {
        const fullCityName = `${city.cityName}, ${city.state}`;
        
        // Check if already exists (by full name or partial match)
        const alreadyExists = existingCityNames.has(fullCityName.toLowerCase()) ||
          existingCityNames.has(city.cityName.toLowerCase());
        
        if (alreadyExists) {
          skipped++;
          continue;
        }
        
        await storage.addMonitoredCity({
          cityName: fullCityName,
          state: city.state,
          country: city.country,
          priority: city.priority,
          searchQuery: "dental clinic",
          isActive: "true",
        });
        
        existingCityNames.add(fullCityName.toLowerCase());
        added++;
        addedCities.push(fullCityName);
      }
      
      console.log(`Bulk added ${added} priority cities, skipped ${skipped} duplicates`);
      
      res.json({
        success: true,
        added,
        skipped,
        addedCities,
        message: `Added ${added} new priority cities, skipped ${skipped} already existing`,
      });
    } catch (error: any) {
      console.error("Error bulk adding cities:", error);
      res.status(500).json({ error: error.message || "Failed to bulk add cities" });
    }
  });

  app.post("/api/automation/cities/:id/run", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid city ID" });
      }

      const result = await runAutomationForCity(id);
      res.json({
        success: true,
        newLeads: result.newLeads,
        duplicatesSkipped: result.duplicatesSkipped,
        syncedToDLG: result.syncedToDLG,
        message: `Found ${result.newLeads} new leads, skipped ${result.duplicatesSkipped} duplicates`,
      });
    } catch (error: any) {
      logPlaces("error", "Automation run failed", { error: error.message });
      res.status(500).json({ error: error.message || "Failed to run automation" });
    }
  });

  app.post("/api/automation/run-all", async (_req, res) => {
    try {
      logPlaces("info", "Starting run-all automation");
      
      const cities = await storage.getMonitoredCities();
      const activeCities = cities.filter(c => c.isActive === "true");
      
      let totalNewLeads = 0;
      let totalDuplicates = 0;
      let anySyncedToDLG = false;
      const results: { city: string; newLeads: number; duplicatesSkipped: number; error?: string }[] = [];

      for (const city of activeCities) {
        try {
          const result = await runAutomationForCity(city.id);
          totalNewLeads += result.newLeads;
          totalDuplicates += result.duplicatesSkipped;
          if (result.syncedToDLG) anySyncedToDLG = true;
          results.push({
            city: city.cityName,
            newLeads: result.newLeads,
            duplicatesSkipped: result.duplicatesSkipped,
          });
        } catch (err: any) {
          logPlaces("warn", `Failed to process city`, { cityName: city.cityName, error: err.message });
          results.push({
            city: city.cityName,
            newLeads: 0,
            duplicatesSkipped: 0,
            error: err.message,
          });
        }
      }

      await storage.updateAutomationSettings({
        lastGlobalRunAt: new Date(),
        nextGlobalRunAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      logPlaces("info", "Run-all automation completed", { 
        citiesProcessed: activeCities.length, 
        totalNewLeads, 
        totalDuplicates,
        syncedToDLG: anySyncedToDLG 
      });

      res.json({
        success: true,
        totalNewLeads,
        totalDuplicates,
        citiesProcessed: activeCities.length,
        syncedToDLG: anySyncedToDLG,
        results,
        message: `Processed ${activeCities.length} cities, found ${totalNewLeads} new leads`,
      });
    } catch (error: any) {
      logPlaces("error", "Run-all automation failed", { error: error.message });
      res.status(500).json({ error: error.message || "Failed to run automation" });
    }
  });

  app.get("/api/automation/settings", async (_req, res) => {
    try {
      const settings = await storage.getAutomationSettings();
      res.json(settings);
    } catch (error) {
      console.error("Error fetching automation settings:", error);
      res.status(500).json({ error: "Failed to fetch automation settings" });
    }
  });

  app.put("/api/automation/settings", async (req, res) => {
    try {
      const settings = await storage.updateAutomationSettings(req.body);
      res.json(settings);
    } catch (error) {
      console.error("Error updating automation settings:", error);
      res.status(500).json({ error: "Failed to update automation settings" });
    }
  });

  app.post("/api/leads/clean", async (_req, res) => {
    try {
      const removedCount = await storage.cleanInvalidLeads();
      res.json({ 
        success: true, 
        removedCount,
        message: removedCount > 0 ? `Removed ${removedCount} invalid leads` : "No invalid leads found" 
      });
    } catch (error) {
      console.error("Error cleaning leads:", error);
      res.status(500).json({ error: "Failed to clean leads" });
    }
  });

  app.post("/api/leads/sync-all", async (_req, res) => {
    try {
      if (!isSyncConfigured()) {
        return res.status(400).json({ 
          error: "DentalLeadGenius sync not configured. Please set DLG_IMPORT_URL and DLG_IMPORT_API_KEY environment variables." 
        });
      }

      const leads = await storage.getAllLeads();
      if (leads.length === 0) {
        return res.json({ 
          success: true, 
          importedCount: 0, 
          updatedCount: 0, 
          message: "No leads to sync" 
        });
      }

      const result = await bulkSyncLeadsToDLG(leads);
      
      if (!result.success) {
        return res.status(500).json({ 
          success: false, 
          error: result.error,
          message: `Sync failed: ${result.error}` 
        });
      }

      res.json({ 
        success: true, 
        importedCount: result.importedCount, 
        updatedCount: result.updatedCount,
        totalSynced: result.importedCount + result.updatedCount,
        message: `Synced ${result.importedCount + result.updatedCount} leads (${result.importedCount} new, ${result.updatedCount} updated) to DentalLeadGenius` 
      });
    } catch (error: any) {
      console.error("Error syncing all leads:", error);
      res.status(500).json({ error: error.message || "Failed to sync leads" });
    }
  });

  app.post("/api/leads/:id/sync", async (req, res) => {
    try {
      if (!isSyncConfigured()) {
        return res.status(400).json({ 
          error: "DentalLeadGenius sync not configured" 
        });
      }

      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid lead ID" });
      }

      const lead = await storage.getLead(id);
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }

      const result = await syncLeadToDLG(lead);
      
      if (!result.success) {
        return res.status(500).json({ 
          success: false, 
          error: result.error 
        });
      }

      res.json({ 
        success: true, 
        message: "Lead synced to DentalLeadGenius" 
      });
    } catch (error: any) {
      console.error("Error syncing lead:", error);
      res.status(500).json({ error: error.message || "Failed to sync lead" });
    }
  });

  // ============================================
  // Email Campaign Endpoints
  // ============================================

  // Get email campaign stats
  app.get("/api/campaigns/stats", async (_req, res) => {
    try {
      const stats = getCampaignStats();
      const counts = await getEligibleLeadsCount();
      
      res.json({
        timestamp: new Date().toISOString(),
        ...stats,
        leadsWithValidEmail: counts.withValidEmail,
        leadsEligibleNow: counts.eligibleNow,
      });
    } catch (error: any) {
      console.error("Error getting campaign stats:", error);
      res.status(500).json({ error: error.message || "Failed to get campaign stats" });
    }
  });

  // Get next eligible leads preview
  app.get("/api/campaigns/preview", async (_req, res) => {
    try {
      const preview = await getNextEligibleLeadsPreview();
      res.json({
        timestamp: new Date().toISOString(),
        count: preview.length,
        leads: preview,
      });
    } catch (error: any) {
      console.error("Error getting preview:", error);
      res.status(500).json({ error: error.message || "Failed to get preview" });
    }
  });

  // Run email campaign cycle manually
  app.post("/api/campaigns/run", async (_req, res) => {
    try {
      const result = await runEmailCampaignCycle();
      res.json({
        timestamp: new Date().toISOString(),
        ...result,
      });
    } catch (error: any) {
      console.error("Error running campaign:", error);
      res.status(500).json({ error: error.message || "Failed to run campaign" });
    }
  });

  // Start automated scheduler
  app.post("/api/campaigns/scheduler/start", async (_req, res) => {
    try {
      startEmailScheduler();
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        message: "Email scheduler started - will run every 10 minutes",
        isRunning: isSchedulerRunning(),
      });
    } catch (error: any) {
      console.error("Error starting scheduler:", error);
      res.status(500).json({ error: error.message || "Failed to start scheduler" });
    }
  });

  // Stop automated scheduler
  app.post("/api/campaigns/scheduler/stop", async (_req, res) => {
    try {
      stopEmailScheduler();
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        message: "Email scheduler stopped",
        isRunning: isSchedulerRunning(),
      });
    } catch (error: any) {
      console.error("Error stopping scheduler:", error);
      res.status(500).json({ error: error.message || "Failed to stop scheduler" });
    }
  });

  // Get scheduler status
  app.get("/api/campaigns/scheduler/status", async (_req, res) => {
    try {
      const stats = getCampaignStats();
      res.json({
        timestamp: new Date().toISOString(),
        isRunning: isSchedulerRunning(),
        lastRunAt: stats.lastRunAt,
        nextRunAt: stats.nextRunAt,
      });
    } catch (error: any) {
      console.error("Error getting scheduler status:", error);
      res.status(500).json({ error: error.message || "Failed to get scheduler status" });
    }
  });

  // Create a new campaign
  app.post("/api/campaigns/create", async (req, res) => {
    try {
      const { name } = req.body;
      if (!name) {
        return res.status(400).json({ error: "Campaign name is required" });
      }
      
      const campaign = createCampaign(name);
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        campaign,
      });
    } catch (error: any) {
      console.error("Error creating campaign:", error);
      res.status(500).json({ error: error.message || "Failed to create campaign" });
    }
  });

  // Get email history for a lead
  app.get("/api/leads/:id/emails", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid lead ID" });
      }
      
      const history = getLeadEmailHistory(id);
      res.json({
        timestamp: new Date().toISOString(),
        leadId: id,
        emailCount: history.length,
        emails: history,
      });
    } catch (error: any) {
      console.error("Error getting email history:", error);
      res.status(500).json({ error: error.message || "Failed to get email history" });
    }
  });

  // ============================================
  // Email Extractor Endpoints
  // ============================================

  // Run email extraction manually
  app.post("/api/email-extractor/run", async (req, res) => {
    try {
      const limit = req.body.limit || 20;
      
      // Validate limit
      if (typeof limit !== "number" || limit < 1 || limit > 100) {
        return res.status(400).json({ error: "Limit must be between 1 and 100" });
      }
      
      const result = await runEmailExtraction(limit);
      res.json({
        timestamp: new Date().toISOString(),
        ...result,
      });
    } catch (error: any) {
      console.error("Error running email extraction:", error);
      res.status(500).json({ error: error.message || "Failed to run email extraction" });
    }
  });

  // Get email extractor status
  app.get("/api/email-extractor/status", async (_req, res) => {
    try {
      const status = await getExtractorStatus();
      res.json({
        timestamp: new Date().toISOString(),
        ...status,
      });
    } catch (error: any) {
      console.error("Error getting extractor status:", error);
      res.status(500).json({ error: error.message || "Failed to get extractor status" });
    }
  });

  // Start email extractor scheduler
  app.post("/api/email-extractor/scheduler/start", async (_req, res) => {
    try {
      startEmailExtractorScheduler();
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        message: "USA Lead Radar started - enriching US dental clinic leads every 10 minutes",
        isRunning: isExtractorSchedulerRunning(),
      });
    } catch (error: any) {
      console.error("Error starting extractor scheduler:", error);
      res.status(500).json({ error: error.message || "Failed to start scheduler" });
    }
  });

  // Stop email extractor scheduler
  app.post("/api/email-extractor/scheduler/stop", async (_req, res) => {
    try {
      stopEmailExtractorScheduler();
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        message: "Email extractor scheduler stopped",
        isRunning: isExtractorSchedulerRunning(),
      });
    } catch (error: any) {
      console.error("Error stopping extractor scheduler:", error);
      res.status(500).json({ error: error.message || "Failed to stop scheduler" });
    }
  });

  // Clear failed websites cache
  app.post("/api/email-extractor/clear-failed", async (_req, res) => {
    try {
      clearFailedWebsites();
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        message: "Failed websites cache cleared - they will be retried on next extraction",
      });
    } catch (error: any) {
      console.error("Error clearing failed websites:", error);
      res.status(500).json({ error: error.message || "Failed to clear cache" });
    }
  });

  // ============================================
  // 14-Day Email Re-Extraction Endpoints
  // ============================================

  // Get stats on leads due for 14-day re-extraction
  app.get("/api/email-extractor/re-extraction/stats", async (_req, res) => {
    try {
      const stats = await getReExtractionStats();
      res.json({
        timestamp: new Date().toISOString(),
        ...stats,
        description: "Leads with valid email that haven't been re-extracted in 14+ days",
      });
    } catch (error: any) {
      console.error("Error getting re-extraction stats:", error);
      res.status(500).json({ error: error.message || "Failed to get re-extraction stats" });
    }
  });

  // Run 14-day re-extraction cycle manually
  app.post("/api/email-extractor/re-extraction/run", async (req, res) => {
    try {
      const limit = req.body.limit || 10;
      
      // Validate limit
      if (typeof limit !== "number" || limit < 1 || limit > 50) {
        return res.status(400).json({ error: "Limit must be between 1 and 50" });
      }
      
      const result = await runReExtractionCycle(limit);
      res.json({
        timestamp: new Date().toISOString(),
        ...result,
        description: "Refreshed emails for leads that were last extracted 14+ days ago",
      });
    } catch (error: any) {
      console.error("Error running re-extraction cycle:", error);
      res.status(500).json({ error: error.message || "Failed to run re-extraction cycle" });
    }
  });

  // Clean up test/dummy leads - only keeps REAL clinic data
  app.post("/api/leads/cleanup-test-data", async (req, res) => {
    try {
      const leads = await storage.getAllLeads();
      const testPatterns = [
        /test/i,
        /dummy/i,
        /example/i,
        /e2e/i,
        /mock/i,
        /fake/i,
        /sample/i,
      ];
      
      const testLeads = leads.filter(lead => {
        const name = lead.clinicName || "";
        const city = lead.city || "";
        const source = lead.source || "";
        const url = lead.googleMapsUrl || "";
        
        return testPatterns.some(pattern => 
          pattern.test(name) || 
          pattern.test(city) || 
          pattern.test(source) ||
          pattern.test(url)
        );
      });
      
      if (testLeads.length === 0) {
        return res.json({
          success: true,
          deleted: 0,
          message: "No test/dummy leads found"
        });
      }
      
      let deletedCount = 0;
      for (const lead of testLeads) {
        await storage.deleteLead(lead.id);
        deletedCount++;
      }
      
      console.log(`Cleaned up ${deletedCount} test/dummy leads`);
      
      res.json({
        success: true,
        deleted: deletedCount,
        message: `Removed ${deletedCount} test/dummy leads. Database now contains only REAL clinic data.`
      });
    } catch (error: any) {
      console.error("Error cleaning up test data:", error);
      res.status(500).json({ error: error.message || "Failed to clean up test data" });
    }
  });

  // ============================================
  // USA Lead Radar Status Endpoint
  // ============================================
  
  // Get comprehensive USA lead enrichment stats
  app.get("/api/usa-radar/status", async (_req, res) => {
    try {
      const allLeads = await storage.getAllLeads();
      const status = await getExtractorStatus();
      
      // USA-specific stats
      const usLeads = allLeads.filter(l => {
        const country = (l.country || l.countryCode || '').toUpperCase();
        return country === 'US' || country === '' || !country;
      });
      
      const usLeadsWithEmail = usLeads.filter(l => l.email && l.email.trim() !== '').length;
      const usLeadsWithoutEmail = usLeads.length - usLeadsWithEmail;
      const usLeadsWithWebsite = usLeads.filter(l => l.website && l.website.trim() !== '').length;
      const usLeadsSynced = usLeads.filter(l => l.syncStatus === 'synced').length;
      const usLeadsPending = usLeads.filter(l => l.syncStatus === 'pending').length;
      const usLeadsFailed = usLeads.filter(l => l.syncStatus === 'failed').length;
      
      // Enrichment eligibility
      const eligibleForEnrichment = usLeads.filter(l => 
        (!l.email || l.email.trim() === '') &&
        l.website && l.website.trim() !== '' &&
        (l.emailRetryCount || 0) < 3 &&
        l.isDuplicate !== 'true'
      ).length;
      
      res.json({
        timestamp: new Date().toISOString(),
        status: "active",
        message: "USA Lead Radar is active. Collecting, enriching, and syncing US dental clinic leads every 10 minutes.",
        
        // Core USA stats
        totalLeadsUS: usLeads.length,
        leadsWithEmailUS: usLeadsWithEmail,
        leadsWithoutEmailUS: usLeadsWithoutEmail,
        leadsWithWebsiteUS: usLeadsWithWebsite,
        leadsEligibleForEnrichment: eligibleForEnrichment,
        
        // Sync stats
        leadsSynced: usLeadsSynced,
        leadsPendingSync: usLeadsPending,
        leadsFailedSync: usLeadsFailed,
        
        // Last run stats
        lastRunAt: status.lastRunAt,
        lastRunProcessed: status.lastRunProcessed,
        lastRunEmailsFound: status.lastRunEmailsFound,
        
        // Scheduler info
        schedulerActive: status.schedulerActive,
        nextScheduledRun: status.nextScheduledRun,
        isCurrentlyRunning: status.isRunning,
        
        // AI enhancement stats
        aiStats: status.aiStats,
      });
    } catch (error: any) {
      console.error("Error getting USA radar status:", error);
      res.status(500).json({ error: error.message || "Failed to get USA radar status" });
    }
  });

  // ============================================
  // LEAD SCRAPER AGENT Endpoints
  // ============================================

  // Get Lead Scraper Agent status
  app.get("/api/lead-scraper/status", async (_req, res) => {
    try {
      const status = await getLeadScraperStatus();
      res.json({
        timestamp: new Date().toISOString(),
        agent: "Lead Scraper Agent",
        role: "Collects dental clinic leads from Google Maps across USA/Canada cities",
        ...status,
      });
    } catch (error: any) {
      console.error("Error getting lead scraper status:", error);
      res.status(500).json({ error: error.message || "Failed to get lead scraper status" });
    }
  });

  // Run lead collection manually
  app.post("/api/lead-scraper/run", async (req, res) => {
    try {
      const limit = req.body.limit || 10;
      const result = await runLeadCollection(limit);
      
      res.json({
        timestamp: new Date().toISOString(),
        message: result.newLeads > 0 
          ? `New batch ready: ${result.newLeads} leads for campaigns`
          : `Collection complete: ${result.citiesProcessed} cities processed`,
        ...result,
      });
    } catch (error: any) {
      console.error("Error running lead collection:", error);
      res.status(500).json({ error: error.message || "Failed to run lead collection" });
    }
  });

  // Start Lead Scraper scheduler
  app.post("/api/lead-scraper/scheduler/start", async (_req, res) => {
    try {
      startLeadScraperScheduler();
      const status = await getLeadScraperStatus();
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        message: "Lead Scraper Agent started - collecting from 10 cities every 30 minutes",
        ...status,
      });
    } catch (error: any) {
      console.error("Error starting lead scraper scheduler:", error);
      res.status(500).json({ error: error.message || "Failed to start lead scraper" });
    }
  });

  // Stop Lead Scraper scheduler
  app.post("/api/lead-scraper/scheduler/stop", async (_req, res) => {
    try {
      stopLeadScraperScheduler();
      const status = await getLeadScraperStatus();
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        message: "Lead Scraper Agent stopped",
        ...status,
      });
    } catch (error: any) {
      console.error("Error stopping lead scraper scheduler:", error);
      res.status(500).json({ error: error.message || "Failed to stop lead scraper" });
    }
  });

  // Export leads batch for EMAIL SEQUENCE AGENT
  app.get("/api/lead-scraper/export", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 500;
      const format = (req.query.format as string) || 'json';
      
      if (format !== 'json' && format !== 'csv') {
        return res.status(400).json({ error: "Format must be 'json' or 'csv'" });
      }
      
      const batch = await exportLeadBatch(limit, format as 'json' | 'csv');
      
      res.json({
        timestamp: new Date().toISOString(),
        message: `New batch ready: ${batch.count} leads for campaigns`,
        batchId: batch.batchId,
        count: batch.count,
        format: batch.format,
        sample: batch.sample,
        downloadReady: true,
      });
    } catch (error: any) {
      console.error("Error exporting leads batch:", error);
      res.status(500).json({ error: error.message || "Failed to export leads" });
    }
  });

  // Download leads batch file
  app.get("/api/lead-scraper/export/download", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 500;
      const format = (req.query.format as string) || 'json';
      
      if (format !== 'json' && format !== 'csv') {
        return res.status(400).json({ error: "Format must be 'json' or 'csv'" });
      }
      
      const batch = await exportLeadBatch(limit, format as 'json' | 'csv');
      
      const filename = `dental_leads_${batch.batchId}.${format}`;
      const contentType = format === 'csv' ? 'text/csv' : 'application/json';
      
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(batch.data);
    } catch (error: any) {
      console.error("Error downloading leads batch:", error);
      res.status(500).json({ error: error.message || "Failed to download leads" });
    }
  });

  // ============================================
  // TWO-AGENT SYSTEM STATUS
  // ============================================

  // Get combined status of HELPER and GENIUS agents
  app.get("/api/agents/status", async (_req, res) => {
    try {
      const status = await getTwoAgentStatus();
      res.json(status);
    } catch (error: any) {
      console.error("Error getting agent status:", error);
      res.status(500).json({ error: error.message || "Failed to get agent status" });
    }
  });

  // ============================================
  // GENIUS LEAD IMPORT API (for external HELPER apps)
  // ============================================

  // Import leads from external HELPER scraper
  app.post("/api/genius/import-leads", async (req, res) => {
    try {
      const apiKey = req.headers["x-api-key"] as string;
      const expectedKey = process.env.DLG_IMPORT_API_KEY;
      
      if (!apiKey || apiKey !== expectedKey) {
        console.error("[GENIUS-IMPORT] Invalid or missing API key");
        return res.status(401).json({ error: "Invalid API key" });
      }
      
      const { source, leads } = req.body;
      
      if (!leads || !Array.isArray(leads) || leads.length === 0) {
        return res.status(400).json({ error: "No leads provided" });
      }
      
      console.log(`[GENIUS-IMPORT] Received ${leads.length} leads from source: ${source || 'unknown'}`);
      
      let imported = 0;
      let duplicates = 0;
      let errors = 0;
      const importedIds: number[] = [];
      
      for (const lead of leads) {
        try {
          if (!lead.clinicName) {
            console.log(`[GENIUS-IMPORT] Skipping lead without clinicName`);
            errors++;
            continue;
          }
          
          const existingLeads = await storage.getAllLeads();
          const isDuplicate = existingLeads.some(
            (existing) => 
              (lead.email && existing.email?.toLowerCase() === lead.email.toLowerCase()) ||
              (existing.clinicName?.toLowerCase() === lead.clinicName.toLowerCase() &&
               existing.city?.toLowerCase() === (lead.city || '').toLowerCase())
          );
          
          if (isDuplicate) {
            duplicates++;
            continue;
          }
          
          const newLead = await storage.createLead({
            clinicName: lead.clinicName,
            email: lead.email || null,
            phone: lead.phone || null,
            city: lead.city || null,
            state: lead.state || null,
            website: lead.website || null,
            country: lead.country || 'USA',
            googleMapsUrl: lead.googleMapsUrl || `https://maps.google.com/?q=${encodeURIComponent(lead.clinicName + ' ' + (lead.city || ''))}`,
            source: source || 'helper-import',
            status: 'new',
            syncStatus: lead.email ? 'pending' : 'needs_email',
            hasValidEmail: lead.email ? 'true' : 'false',
          });
          
          imported++;
          importedIds.push(newLead.id);
          
        } catch (err: any) {
          console.error(`[GENIUS-IMPORT] Error importing lead:`, err.message);
          errors++;
        }
      }
      
      recordHelperActivity({
        leadsCollected: imported,
        leadsValidated: imported,
        duplicatesRemoved: duplicates,
      });
      
      console.log(`[GENIUS-IMPORT] Import complete: ${imported} imported, ${duplicates} duplicates, ${errors} errors`);
      
      res.json({
        success: true,
        message: `Imported ${imported} leads successfully`,
        stats: {
          received: leads.length,
          imported,
          duplicates,
          errors,
        },
        importedIds,
      });
      
    } catch (error: any) {
      console.error("[GENIUS-IMPORT] Import failed:", error);
      res.status(500).json({ error: error.message || "Import failed" });
    }
  });

  // Get GENIUS import status (for HELPER to check connectivity)
  app.get("/api/genius/status", async (_req, res) => {
    try {
      const leads = await storage.getAllLeads();
      const readyForEmail = leads.filter(l => l.emailStatus === 'ready' && l.email).length;
      const inSequence = leads.filter(l => l.emailStatus === 'in_sequence').length;
      
      res.json({
        status: "online",
        timestamp: new Date().toISOString(),
        leadsReadyForEmail: readyForEmail,
        leadsInSequence: inSequence,
        totalLeads: leads.length,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ============================================
  // HELPER AGENT ENDPOINTS (USA Lead Collection)
  // ============================================

  // Get HELPER agent status
  app.get("/api/helper/status", async (_req, res) => {
    try {
      const { getHelperStatus } = await import("./helper-agent");
      const status = getHelperStatus();
      res.json({
        timestamp: new Date().toISOString(),
        ...status,
      });
    } catch (error: any) {
      console.error("Error getting HELPER status:", error);
      res.status(500).json({ error: error.message || "Failed to get HELPER status" });
    }
  });

  // Start HELPER scheduler
  app.post("/api/helper/start", async (_req, res) => {
    try {
      const { startHelperScheduler, getHelperStatus } = await import("./helper-agent");
      startHelperScheduler();
      const status = getHelperStatus();
      res.json({
        success: true,
        message: "HELPER Agent started - collecting USA dental leads every 10 minutes",
        status,
      });
    } catch (error: any) {
      console.error("Error starting HELPER:", error);
      res.status(500).json({ error: error.message || "Failed to start HELPER" });
    }
  });

  // Stop HELPER scheduler
  app.post("/api/helper/stop", async (_req, res) => {
    try {
      const { stopHelperScheduler, getHelperStatus } = await import("./helper-agent");
      stopHelperScheduler();
      const status = getHelperStatus();
      res.json({
        success: true,
        message: "HELPER Agent stopped",
        status,
      });
    } catch (error: any) {
      console.error("Error stopping HELPER:", error);
      res.status(500).json({ error: error.message || "Failed to stop HELPER" });
    }
  });

  // Run HELPER collection cycle manually
  app.post("/api/helper/run", async (_req, res) => {
    try {
      const { runHelperCollectionCycle } = await import("./helper-agent");
      const result = await runHelperCollectionCycle();
      res.json({
        timestamp: new Date().toISOString(),
        ...result,
      });
    } catch (error: any) {
      console.error("Error running HELPER cycle:", error);
      res.status(500).json({ error: error.message || "Failed to run HELPER cycle" });
    }
  });

  // Get USA city list
  app.get("/api/helper/cities", async (_req, res) => {
    try {
      const { USA_CITY_LIST, HELPER_CONFIG } = await import("./helper-agent");
      res.json({
        totalCities: USA_CITY_LIST.length,
        priorityCities: USA_CITY_LIST.filter(c => c.priority).length,
        regularCities: USA_CITY_LIST.filter(c => !c.priority).length,
        citiesPerRun: HELPER_CONFIG.CITIES_PER_RUN,
        cities: USA_CITY_LIST,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ============================================
  // PHASE-2 ULTRA OPTIMIZATION ENDPOINTS
  // ============================================

  // Get Phase-2 lead score for a specific lead
  app.get("/api/phase2/lead/:id/score", async (req, res) => {
    try {
      const leadId = parseInt(req.params.id);
      const lead = await storage.getLead(leadId);
      
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }
      
      const score = calculatePhase2Score(lead);
      res.json({
        leadId,
        clinicName: lead.clinicName,
        ...score,
      });
    } catch (error: any) {
      console.error("Error getting Phase-2 score:", error);
      res.status(500).json({ error: error.message || "Failed to get Phase-2 score" });
    }
  });

  // Get lead temperature
  app.get("/api/phase2/lead/:id/temperature", async (req, res) => {
    try {
      const leadId = parseInt(req.params.id);
      const temp = getLeadTemperature(leadId);
      res.json(temp);
    } catch (error: any) {
      console.error("Error getting lead temperature:", error);
      res.status(500).json({ error: error.message || "Failed to get lead temperature" });
    }
  });

  // Get temperature summary across all leads
  app.get("/api/phase2/temperature/summary", async (_req, res) => {
    try {
      const summary = getTemperatureSummary();
      const byTemp = getLeadsByTemperature();
      res.json({ ...summary, leadsByTemperature: byTemp.stats });
    } catch (error: any) {
      console.error("Error getting temperature summary:", error);
      res.status(500).json({ error: error.message || "Failed to get temperature summary" });
    }
  });

  // Get throttle status
  app.get("/api/phase2/throttle/status", async (_req, res) => {
    try {
      const status = getThrottleStatus();
      res.json(status);
    } catch (error: any) {
      console.error("Error getting throttle status:", error);
      res.status(500).json({ error: error.message || "Failed to get throttle status" });
    }
  });

  // Reset throttle (emergency)
  app.post("/api/phase2/throttle/reset", async (_req, res) => {
    try {
      const state = resetThrottle();
      res.json({ success: true, message: "Throttle reset to defaults", state });
    } catch (error: any) {
      console.error("Error resetting throttle:", error);
      res.status(500).json({ error: error.message || "Failed to reset throttle" });
    }
  });

  // Get daily performance report
  app.get("/api/phase2/performance/daily", async (_req, res) => {
    try {
      const report = getDailyReport();
      res.json(report);
    } catch (error: any) {
      console.error("Error getting daily report:", error);
      res.status(500).json({ error: error.message || "Failed to get daily report" });
    }
  });

  // Log performance summary to console
  app.post("/api/phase2/performance/log", async (_req, res) => {
    try {
      logPerformanceSummary();
      res.json({ success: true, message: "Performance summary logged to console" });
    } catch (error: any) {
      console.error("Error logging performance:", error);
      res.status(500).json({ error: error.message || "Failed to log performance" });
    }
  });

  // ============================================
  // EMAIL ENGAGEMENT TRACKING WEBHOOKS
  // ============================================

  // Record email open
  app.post("/api/tracking/open/:leadId", async (req, res) => {
    try {
      const leadId = parseInt(req.params.leadId);
      const result = recordEmailOpen(leadId);
      res.json({ success: true, temperature: result.temperature, score: result.score });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Record link click
  app.post("/api/tracking/click/:leadId", async (req, res) => {
    try {
      const leadId = parseInt(req.params.leadId);
      const result = recordClick(leadId);
      res.json({ success: true, temperature: result.temperature, score: result.score });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Record reply
  app.post("/api/tracking/reply/:leadId", async (req, res) => {
    try {
      const leadId = parseInt(req.params.leadId);
      const result = recordReply(leadId);
      res.json({ success: true, temperature: result.temperature, score: result.score });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Record demo booking
  app.post("/api/tracking/booking/:leadId", async (req, res) => {
    try {
      const leadId = parseInt(req.params.leadId);
      const result = recordBooking(leadId);
      
      // Also record in daily performance
      recordGeniusActivity({ demosBooked: 1 });
      
      res.json({ success: true, temperature: result.temperature, score: result.score });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Record unsubscribe
  app.post("/api/tracking/unsubscribe/:leadId", async (req, res) => {
    try {
      const leadId = parseInt(req.params.leadId);
      const result = recordUnsubscribe(leadId);
      
      // Also update lead in storage
      await storage.updateLead({ id: leadId, emailOptOut: 'true' });
      
      res.json({ success: true, temperature: result.temperature, score: result.score });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ============================================
  // AI Enrichment Pipeline Endpoints
  // ============================================

  // Get enrichment pipeline status
  app.get("/api/enrichment/status", async (_req, res) => {
    try {
      const { getPipelineStatus } = await import("./enrichment-pipeline");
      const status = getPipelineStatus();
      
      res.json({
        timestamp: new Date().toISOString(),
        ...status,
      });
    } catch (error: any) {
      console.error("Error getting enrichment status:", error);
      res.status(500).json({ error: error.message || "Failed to get enrichment status" });
    }
  });

  // Run enrichment pipeline manually
  app.post("/api/enrichment/run", async (req, res) => {
    try {
      const { runEnrichmentPipeline } = await import("./enrichment-pipeline");
      const limit = req.body.limit || 15;
      
      const result = await runEnrichmentPipeline(limit);
      
      res.json({
        timestamp: new Date().toISOString(),
        ...result,
      });
    } catch (error: any) {
      console.error("Error running enrichment pipeline:", error);
      res.status(500).json({ error: error.message || "Failed to run enrichment pipeline" });
    }
  });

  // Start enrichment scheduler
  app.post("/api/enrichment/scheduler/start", async (_req, res) => {
    try {
      const { startEnrichmentScheduler, getPipelineStatus } = await import("./enrichment-pipeline");
      startEnrichmentScheduler();
      
      const status = getPipelineStatus();
      
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        message: "Enrichment scheduler started - will run every 25 minutes",
        isRunning: status.schedulerActive,
        nextScheduledRun: status.nextScheduledRun,
      });
    } catch (error: any) {
      console.error("Error starting enrichment scheduler:", error);
      res.status(500).json({ error: error.message || "Failed to start scheduler" });
    }
  });

  // Stop enrichment scheduler
  app.post("/api/enrichment/scheduler/stop", async (_req, res) => {
    try {
      const { stopEnrichmentScheduler, getPipelineStatus } = await import("./enrichment-pipeline");
      stopEnrichmentScheduler();
      
      const status = getPipelineStatus();
      
      res.json({
        timestamp: new Date().toISOString(),
        success: true,
        message: "Enrichment scheduler stopped",
        isRunning: status.schedulerActive,
      });
    } catch (error: any) {
      console.error("Error stopping enrichment scheduler:", error);
      res.status(500).json({ error: error.message || "Failed to stop scheduler" });
    }
  });

  // Get AI enrichment debug diagnostics
  app.get("/api/enrichment/debug", async (_req, res) => {
    try {
      const leads = await storage.getAllLeads();
      
      // Calculate AI enrichment stats
      const stats = {
        total: leads.length,
        withEmail: leads.filter(l => l.email).length,
        withWebsite: leads.filter(l => l.website).length,
        withPhone: leads.filter(l => l.phone).length,
        
        // AI Email Classification
        emailVerified: leads.filter(l => l.emailVerified === "true").length,
        avgEmailConfidence: Math.round(
          leads.reduce((sum, l) => sum + (l.emailConfidence || 0), 0) / 
          Math.max(1, leads.filter(l => l.email).length)
        ),
        
        // AI Lead Scoring Tiers
        tierA: leads.filter(l => l.aiLeadTier === "A").length,
        tierB: leads.filter(l => l.aiLeadTier === "B").length,
        tierC: leads.filter(l => l.aiLeadTier === "C" || !l.aiLeadTier).length,
        avgLeadScore: Math.round(
          leads.reduce((sum, l) => sum + (l.aiLeadScore || l.score || 0), 0) / 
          Math.max(1, leads.length)
        ),
        
        // Fraud Detection
        highFraudRisk: leads.filter(l => (l.aiFraudRiskScore || 0) >= 50).length,
        mediumFraudRisk: leads.filter(l => (l.aiFraudRiskScore || 0) >= 25 && (l.aiFraudRiskScore || 0) < 50).length,
        lowFraudRisk: leads.filter(l => (l.aiFraudRiskScore || 0) < 25).length,
        
        // Duplicate Detection
        duplicates: leads.filter(l => l.isDuplicate === "true").length,
        uniqueLeads: leads.filter(l => l.isDuplicate !== "true").length,
        
        // Website Discovery
        websiteDiscovered: leads.filter(l => l.websiteDiscoveryStatus === "discovered").length,
        websiteFailed: leads.filter(l => l.websiteDiscoveryStatus === "failed").length,
        websitePending: leads.filter(l => !l.websiteDiscoveryStatus || l.websiteDiscoveryStatus === "pending").length,
        
        // Enrichment Phases
        phaseComplete: leads.filter(l => l.enrichmentPhase === "complete").length,
        phaseInProgress: leads.filter(l => l.enrichmentPhase && l.enrichmentPhase !== "complete" && l.enrichmentPhase !== "pending").length,
        phasePending: leads.filter(l => !l.enrichmentPhase || l.enrichmentPhase === "pending").length,
        
        // Multi-country
        countryUS: leads.filter(l => l.countryCode === "US").length,
        countryCA: leads.filter(l => l.countryCode === "CA").length,
        countryUK: leads.filter(l => l.countryCode === "UK").length,
        countryAU: leads.filter(l => l.countryCode === "AU").length,
        countryUnknown: leads.filter(l => !l.countryCode).length,
        
        // Sync Status
        synced: leads.filter(l => l.syncStatus === "synced").length,
        syncPending: leads.filter(l => l.syncStatus === "pending").length,
        syncFailed: leads.filter(l => l.syncStatus === "failed").length,
      };
      
      const { getPipelineStatus } = await import("./enrichment-pipeline");
      const pipelineStatus = getPipelineStatus();
      
      res.json({
        timestamp: new Date().toISOString(),
        stats,
        pipeline: pipelineStatus,
        recommendations: generateEnrichmentRecommendations(stats),
      });
    } catch (error: any) {
      console.error("Error getting enrichment debug info:", error);
      res.status(500).json({ error: error.message || "Failed to get debug info" });
    }
  });

  // ============================================
  // Analytics Endpoints
  // ============================================
  
  app.get("/api/analytics/summary", async (_req, res) => {
    try {
      const { getAnalyticsSummary } = await import("./analytics");
      const summary = await getAnalyticsSummary();
      res.json(summary);
    } catch (error: any) {
      console.error("Error getting analytics summary:", error);
      res.status(500).json({ error: error.message || "Failed to get analytics summary" });
    }
  });
  
  app.get("/api/analytics/timeseries", async (req, res) => {
    try {
      const { getAnalyticsTimeseries } = await import("./analytics");
      const period = (req.query.period as "daily" | "weekly" | "monthly") || "daily";
      const days = parseInt(req.query.days as string) || 30;
      const timeseries = await getAnalyticsTimeseries(period, days);
      res.json(timeseries);
    } catch (error: any) {
      console.error("Error getting analytics timeseries:", error);
      res.status(500).json({ error: error.message || "Failed to get analytics timeseries" });
    }
  });
  
  app.get("/api/analytics/funnel", async (_req, res) => {
    try {
      const { getConversionFunnel } = await import("./analytics");
      const funnel = await getConversionFunnel();
      res.json({ timestamp: new Date().toISOString(), stages: funnel });
    } catch (error: any) {
      console.error("Error getting conversion funnel:", error);
      res.status(500).json({ error: error.message || "Failed to get conversion funnel" });
    }
  });
  
  app.get("/api/analytics/cities", async (_req, res) => {
    try {
      const { getLeadsByCity } = await import("./analytics");
      const cities = await getLeadsByCity();
      res.json({ timestamp: new Date().toISOString(), cities });
    } catch (error: any) {
      console.error("Error getting city analytics:", error);
      res.status(500).json({ error: error.message || "Failed to get city analytics" });
    }
  });

  // ============================================
  // Demo Booking Endpoints
  // ============================================
  
  app.post("/api/demo/book", async (req, res) => {
    try {
      const { practiceName, contactName, email, phone, practiceType, preferredDate, preferredTime, notes } = req.body;
      
      if (!practiceName || !contactName || !email || !practiceType || !preferredDate || !preferredTime) {
        return res.status(400).json({ error: "Missing required fields" });
      }
      
      const demoRequest = {
        id: `demo_${Date.now()}`,
        practiceName,
        contactName,
        email,
        phone,
        practiceType,
        preferredDate,
        preferredTime,
        notes,
        createdAt: new Date().toISOString(),
        status: "pending",
      };
      
      console.log("[DEMO] New demo booking request:", JSON.stringify(demoRequest, null, 2));
      
      res.json({
        success: true,
        message: "Demo booked successfully",
        demoId: demoRequest.id,
        scheduledFor: `${preferredDate} at ${preferredTime}`,
      });
    } catch (error: any) {
      console.error("Error booking demo:", error);
      res.status(500).json({ error: error.message || "Failed to book demo" });
    }
  });

  // ============================================
  // Nurture Campaign Endpoints
  // ============================================
  
  app.get("/api/campaigns", async (_req, res) => {
    try {
      const { getAvailableCampaigns, getAllNurtureStates } = await import("./nurture-campaign");
      const campaigns = getAvailableCampaigns();
      const states = getAllNurtureStates();
      
      res.json({
        timestamp: new Date().toISOString(),
        campaigns,
        activeNurtures: states.filter(s => !s.stopped && !s.completed).length,
        completedNurtures: states.filter(s => s.completed).length,
      });
    } catch (error: any) {
      console.error("Error getting campaigns:", error);
      res.status(500).json({ error: error.message || "Failed to get campaigns" });
    }
  });
  
  app.post("/api/campaigns/start", async (req, res) => {
    try {
      const { leadId, campaignId } = req.body;
      
      if (!leadId) {
        return res.status(400).json({ error: "leadId is required" });
      }
      
      const { startNurtureCampaign } = await import("./nurture-campaign");
      const state = startNurtureCampaign(leadId, campaignId);
      
      res.json({
        success: true,
        message: "Nurture campaign started",
        state,
      });
    } catch (error: any) {
      console.error("Error starting campaign:", error);
      res.status(500).json({ error: error.message || "Failed to start campaign" });
    }
  });
  
  app.post("/api/campaigns/stop", async (req, res) => {
    try {
      const { leadId } = req.body;
      
      if (!leadId) {
        return res.status(400).json({ error: "leadId is required" });
      }
      
      const { stopNurtureCampaign } = await import("./nurture-campaign");
      const stopped = stopNurtureCampaign(leadId);
      
      res.json({
        success: stopped,
        message: stopped ? "Campaign stopped" : "No active campaign found",
      });
    } catch (error: any) {
      console.error("Error stopping campaign:", error);
      res.status(500).json({ error: error.message || "Failed to stop campaign" });
    }
  });
  
  app.post("/api/campaigns/process", async (_req, res) => {
    try {
      const { processNurtureCampaigns } = await import("./nurture-campaign");
      const result = await processNurtureCampaigns();
      
      res.json({
        timestamp: new Date().toISOString(),
        ...result,
      });
    } catch (error: any) {
      console.error("Error processing campaigns:", error);
      res.status(500).json({ error: error.message || "Failed to process campaigns" });
    }
  });

  // ============================================
  // SMS Templates Endpoints
  // ============================================
  
  app.get("/api/sms/templates", async (_req, res) => {
    try {
      const { SMS_TEMPLATES, MESSENGER_TEMPLATES } = await import("./sms-templates");
      res.json({
        sms: SMS_TEMPLATES,
        messenger: MESSENGER_TEMPLATES,
      });
    } catch (error: any) {
      console.error("Error getting SMS templates:", error);
      res.status(500).json({ error: error.message || "Failed to get templates" });
    }
  });

  // ============================================
  // Billing Endpoints
  // ============================================
  
  app.get("/api/billing/plans", async (_req, res) => {
    try {
      const { getAllPlans } = await import("./billing");
      const plans = getAllPlans();
      res.json({ plans });
    } catch (error: any) {
      console.error("Error getting plans:", error);
      res.status(500).json({ error: error.message || "Failed to get plans" });
    }
  });
  
  app.post("/api/billing/checkout", async (req, res) => {
    try {
      const { planId, tenantId } = req.body;
      
      if (!planId || !tenantId) {
        return res.status(400).json({ error: "planId and tenantId are required" });
      }
      
      const { createCheckoutSession } = await import("./billing");
      const successUrl = `${req.protocol}://${req.get("host")}/billing/success`;
      const cancelUrl = `${req.protocol}://${req.get("host")}/pricing`;
      
      const session = await createCheckoutSession(planId, tenantId, successUrl, cancelUrl);
      
      res.json({
        success: true,
        checkoutUrl: session.url,
        sessionId: session.id,
      });
    } catch (error: any) {
      console.error("Error creating checkout session:", error);
      res.status(500).json({ error: error.message || "Failed to create checkout session" });
    }
  });
  
  app.get("/api/billing/subscription/:tenantId", async (req, res) => {
    try {
      const { getSubscription } = await import("./billing");
      const subscription = await getSubscription(req.params.tenantId);
      
      if (!subscription) {
        return res.status(404).json({ error: "No subscription found" });
      }
      
      res.json({ subscription });
    } catch (error: any) {
      console.error("Error getting subscription:", error);
      res.status(500).json({ error: error.message || "Failed to get subscription" });
    }
  });
  
  app.post("/api/billing/subscription/create", async (req, res) => {
    try {
      const { tenantId, planId, trialDays } = req.body;
      
      if (!tenantId || !planId) {
        return res.status(400).json({ error: "tenantId and planId are required" });
      }
      
      const { createSubscription } = await import("./billing");
      const subscription = await createSubscription(tenantId, planId, trialDays);
      
      res.json({
        success: true,
        subscription,
      });
    } catch (error: any) {
      console.error("Error creating subscription:", error);
      res.status(500).json({ error: error.message || "Failed to create subscription" });
    }
  });
  
  app.post("/api/billing/subscription/cancel", async (req, res) => {
    try {
      const { tenantId, atPeriodEnd } = req.body;
      
      if (!tenantId) {
        return res.status(400).json({ error: "tenantId is required" });
      }
      
      const { cancelSubscription } = await import("./billing");
      const subscription = await cancelSubscription(tenantId, atPeriodEnd);
      
      if (!subscription) {
        return res.status(404).json({ error: "No subscription found" });
      }
      
      res.json({
        success: true,
        subscription,
      });
    } catch (error: any) {
      console.error("Error canceling subscription:", error);
      res.status(500).json({ error: error.message || "Failed to cancel subscription" });
    }
  });
  
  app.post("/api/billing/portal", async (req, res) => {
    try {
      const { tenantId } = req.body;
      
      if (!tenantId) {
        return res.status(400).json({ error: "tenantId is required" });
      }
      
      const { createBillingPortalSession } = await import("./billing");
      const returnUrl = `${req.protocol}://${req.get("host")}/dashboard`;
      const session = await createBillingPortalSession(tenantId, returnUrl);
      
      res.json({
        success: true,
        portalUrl: session.url,
      });
    } catch (error: any) {
      console.error("Error creating billing portal session:", error);
      res.status(500).json({ error: error.message || "Failed to create portal session" });
    }
  });
  
  app.post("/api/billing/webhook", async (req, res) => {
    try {
      const { handleWebhookEvent } = await import("./billing");
      await handleWebhookEvent(req.body);
      res.json({ received: true });
    } catch (error: any) {
      console.error("Error handling webhook:", error);
      res.status(400).json({ error: error.message || "Webhook handling failed" });
    }
  });

  // ============================================
  // Admin Panel Endpoints
  // ============================================
  
  app.get("/api/admin/metrics", async (_req, res) => {
    try {
      const { tenantService } = await import("./tenant-service");
      const metrics = await tenantService.getGlobalMetrics();
      res.json(metrics);
    } catch (error: any) {
      console.error("Error getting admin metrics:", error);
      res.status(500).json({ error: error.message || "Failed to get admin metrics" });
    }
  });
  
  app.get("/api/admin/tenants", async (req, res) => {
    try {
      const { tenantService } = await import("./tenant-service");
      const status = req.query.status as string | undefined;
      const plan = req.query.plan as string | undefined;
      const tenants = await tenantService.listTenants({ status, plan });
      res.json({ tenants, count: tenants.length });
    } catch (error: any) {
      console.error("Error listing tenants:", error);
      res.status(500).json({ error: error.message || "Failed to list tenants" });
    }
  });
  
  app.post("/api/admin/tenants", async (req, res) => {
    try {
      const { tenantService } = await import("./tenant-service");
      const tenant = await tenantService.createTenant(req.body);
      res.status(201).json(tenant);
    } catch (error: any) {
      console.error("Error creating tenant:", error);
      res.status(400).json({ error: error.message || "Failed to create tenant" });
    }
  });
  
  app.get("/api/admin/tenants/:tenantId", async (req, res) => {
    try {
      const { tenantService } = await import("./tenant-service");
      const tenant = await tenantService.getTenant(req.params.tenantId);
      if (!tenant) {
        return res.status(404).json({ error: "Tenant not found" });
      }
      res.json(tenant);
    } catch (error: any) {
      console.error("Error getting tenant:", error);
      res.status(500).json({ error: error.message || "Failed to get tenant" });
    }
  });
  
  app.patch("/api/admin/tenants/:tenantId", async (req, res) => {
    try {
      const { tenantService } = await import("./tenant-service");
      const tenant = await tenantService.updateTenant(req.params.tenantId, req.body);
      if (!tenant) {
        return res.status(404).json({ error: "Tenant not found" });
      }
      res.json(tenant);
    } catch (error: any) {
      console.error("Error updating tenant:", error);
      res.status(500).json({ error: error.message || "Failed to update tenant" });
    }
  });
  
  app.get("/api/admin/tenants/:tenantId/users", async (req, res) => {
    try {
      const { tenantService } = await import("./tenant-service");
      const users = await tenantService.getTenantUsers(req.params.tenantId);
      res.json({ users, count: users.length });
    } catch (error: any) {
      console.error("Error getting tenant users:", error);
      res.status(500).json({ error: error.message || "Failed to get tenant users" });
    }
  });
  
  app.post("/api/admin/tenants/:tenantId/users", async (req, res) => {
    try {
      const { tenantService } = await import("./tenant-service");
      const user = await tenantService.addUserToTenant({
        ...req.body,
        tenantId: req.params.tenantId,
      });
      res.status(201).json(user);
    } catch (error: any) {
      console.error("Error adding user to tenant:", error);
      res.status(400).json({ error: error.message || "Failed to add user" });
    }
  });
  
  app.get("/api/admin/tenants/:tenantId/locations", async (req, res) => {
    try {
      const { tenantService } = await import("./tenant-service");
      const locations = await tenantService.getTenantLocations(req.params.tenantId);
      res.json({ locations, count: locations.length });
    } catch (error: any) {
      console.error("Error getting tenant locations:", error);
      res.status(500).json({ error: error.message || "Failed to get tenant locations" });
    }
  });
  
  app.post("/api/admin/tenants/:tenantId/upgrade", async (req, res) => {
    try {
      const { tenantService } = await import("./tenant-service");
      const { plan } = req.body;
      const tenant = await tenantService.upgradePlan(req.params.tenantId, plan);
      if (!tenant) {
        return res.status(404).json({ error: "Tenant not found" });
      }
      res.json(tenant);
    } catch (error: any) {
      console.error("Error upgrading tenant plan:", error);
      res.status(500).json({ error: error.message || "Failed to upgrade plan" });
    }
  });
  
  // Rate limit stats endpoint
  app.get("/api/admin/rate-limits", async (_req, res) => {
    try {
      const { rateLimiter } = await import("./rate-limiter");
      const stats = rateLimiter.getStats();
      res.json(stats);
    } catch (error: any) {
      console.error("Error getting rate limit stats:", error);
      res.status(500).json({ error: error.message || "Failed to get rate limit stats" });
    }
  });

  // ============================================
  // Lead Rules Engine Endpoints
  // ============================================
  
  app.get("/api/rules", async (_req, res) => {
    try {
      const { leadRulesEngine } = await import("./lead-rules-engine");
      const rules = leadRulesEngine.getRules();
      res.json({ rules, count: rules.length });
    } catch (error: any) {
      console.error("Error getting rules:", error);
      res.status(500).json({ error: error.message || "Failed to get rules" });
    }
  });
  
  app.post("/api/rules", async (req, res) => {
    try {
      const { leadRulesEngine } = await import("./lead-rules-engine");
      const rule = leadRulesEngine.createRule(req.body);
      res.status(201).json(rule);
    } catch (error: any) {
      console.error("Error creating rule:", error);
      res.status(400).json({ error: error.message || "Failed to create rule" });
    }
  });
  
  app.patch("/api/rules/:ruleId", async (req, res) => {
    try {
      const { leadRulesEngine } = await import("./lead-rules-engine");
      const rule = leadRulesEngine.updateRule(req.params.ruleId, req.body);
      if (!rule) {
        return res.status(404).json({ error: "Rule not found" });
      }
      res.json(rule);
    } catch (error: any) {
      console.error("Error updating rule:", error);
      res.status(500).json({ error: error.message || "Failed to update rule" });
    }
  });
  
  app.delete("/api/rules/:ruleId", async (req, res) => {
    try {
      const { leadRulesEngine } = await import("./lead-rules-engine");
      const success = leadRulesEngine.deleteRule(req.params.ruleId);
      if (!success) {
        return res.status(404).json({ error: "Rule not found" });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error("Error deleting rule:", error);
      res.status(500).json({ error: error.message || "Failed to delete rule" });
    }
  });
  
  app.get("/api/rules/stats", async (_req, res) => {
    try {
      const { leadRulesEngine } = await import("./lead-rules-engine");
      const stats = leadRulesEngine.getStats();
      res.json(stats);
    } catch (error: any) {
      console.error("Error getting rules stats:", error);
      res.status(500).json({ error: error.message || "Failed to get rules stats" });
    }
  });
  
  // Fraud Alerts Endpoints
  app.get("/api/alerts", async (req, res) => {
    try {
      const { leadRulesEngine } = await import("./lead-rules-engine");
      const isResolved = req.query.resolved === "true" ? true : 
                         req.query.resolved === "false" ? false : undefined;
      const severity = req.query.severity as string | undefined;
      const alertType = req.query.type as string | undefined;
      
      const alerts = leadRulesEngine.getAlerts({ isResolved, severity, alertType });
      res.json({ alerts, count: alerts.length });
    } catch (error: any) {
      console.error("Error getting alerts:", error);
      res.status(500).json({ error: error.message || "Failed to get alerts" });
    }
  });
  
  app.post("/api/alerts/:alertId/resolve", async (req, res) => {
    try {
      const { leadRulesEngine } = await import("./lead-rules-engine");
      const { resolvedBy } = req.body;
      const alert = leadRulesEngine.resolveAlert(req.params.alertId, resolvedBy || "system");
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      res.json(alert);
    } catch (error: any) {
      console.error("Error resolving alert:", error);
      res.status(500).json({ error: error.message || "Failed to resolve alert" });
    }
  });

  // ============================================
  // AI AGENT ENDPOINTS
  // ============================================

  // Get AI Agent Stats
  app.get("/api/ai-agents/stats", async (req, res) => {
    try {
      const { aiStorage } = await import("./ai-storage");
      const stats = await aiStorage.getAIAgentStats();
      res.json(stats);
    } catch (error: any) {
      console.error("Error getting AI agent stats:", error);
      res.status(500).json({ error: error.message || "Failed to get AI agent stats" });
    }
  });

  // Demo Booking Agent - Start Conversation
  app.post("/api/ai-agents/demo-booking/start", async (req, res) => {
    try {
      const { demoBookingAgent } = await import("./ai-agent-service");
      const { leadId } = req.body;
      if (!leadId) {
        return res.status(400).json({ error: "leadId is required" });
      }
      const conversation = await demoBookingAgent.startConversation(leadId);
      res.json(conversation);
    } catch (error: any) {
      console.error("Error starting demo booking conversation:", error);
      res.status(500).json({ error: error.message || "Failed to start conversation" });
    }
  });

  // Demo Booking Agent - Process Message
  app.post("/api/ai-agents/demo-booking/message", async (req, res) => {
    try {
      const { demoBookingAgent } = await import("./ai-agent-service");
      const { conversationId, message } = req.body;
      if (!conversationId || !message) {
        return res.status(400).json({ error: "conversationId and message are required" });
      }
      const response = await demoBookingAgent.processMessage(conversationId, message);
      res.json(response);
    } catch (error: any) {
      console.error("Error processing demo booking message:", error);
      res.status(500).json({ error: error.message || "Failed to process message" });
    }
  });

  // Demo Booking Agent - Book Demo
  app.post("/api/ai-agents/demo-booking/book", async (req, res) => {
    try {
      const { demoBookingAgent } = await import("./ai-agent-service");
      const { conversationId, selectedSlot } = req.body;
      if (!conversationId || !selectedSlot) {
        return res.status(400).json({ error: "conversationId and selectedSlot are required" });
      }
      const booking = await demoBookingAgent.bookDemo(conversationId, selectedSlot);
      res.json(booking);
    } catch (error: any) {
      console.error("Error booking demo:", error);
      res.status(500).json({ error: error.message || "Failed to book demo" });
    }
  });

  // High-Ticket Closer - Start Sales Conversation
  app.post("/api/ai-agents/sales/start", async (req, res) => {
    try {
      const { highTicketCloserAgent } = await import("./ai-agent-service");
      const { leadId, demoBookingId } = req.body;
      if (!leadId) {
        return res.status(400).json({ error: "leadId is required" });
      }
      const conversation = await highTicketCloserAgent.startSalesConversation(leadId, demoBookingId);
      res.json(conversation);
    } catch (error: any) {
      console.error("Error starting sales conversation:", error);
      res.status(500).json({ error: error.message || "Failed to start sales conversation" });
    }
  });

  // High-Ticket Closer - Process Message
  app.post("/api/ai-agents/sales/message", async (req, res) => {
    try {
      const { highTicketCloserAgent } = await import("./ai-agent-service");
      const { conversationId, message } = req.body;
      if (!conversationId || !message) {
        return res.status(400).json({ error: "conversationId and message are required" });
      }
      const response = await highTicketCloserAgent.processMessage(conversationId, message);
      res.json(response);
    } catch (error: any) {
      console.error("Error processing sales message:", error);
      res.status(500).json({ error: error.message || "Failed to process message" });
    }
  });

  // Revenue Engine - Create Payment Link
  app.post("/api/ai-agents/payment/create-link", async (req, res) => {
    try {
      const { revenueEngineAgent } = await import("./ai-agent-service");
      const { leadId, plan, billingType } = req.body;
      
      if (!leadId) {
        return res.status(400).json({ error: "leadId is required" });
      }
      
      // Validate plan (defaults to 'starter' if not provided)
      const validPlans = ['starter', 'pro', 'elite', 'elite_premium'];
      const selectedPlan = plan || 'starter';
      if (!validPlans.includes(selectedPlan)) {
        return res.status(400).json({ 
          error: `plan must be one of: ${validPlans.join(', ')}` 
        });
      }
      
      // Validate billingType (defaults to 'lifetime' if not provided)
      const validBillingTypes = ['monthly', 'lifetime'];
      const selectedBillingType = billingType || 'lifetime';
      if (!validBillingTypes.includes(selectedBillingType)) {
        return res.status(400).json({ 
          error: `billingType must be one of: ${validBillingTypes.join(', ')}` 
        });
      }
      
      const payment = await revenueEngineAgent.createPaymentLink(leadId, selectedPlan, selectedBillingType);
      res.json(payment);
    } catch (error: any) {
      console.error("Error creating payment link:", error);
      res.status(500).json({ error: error.message || "Failed to create payment link" });
    }
  });

  // Stripe Webhook Handler
  app.post("/api/webhooks/stripe", async (req, res) => {
    try {
      const { revenueEngineAgent } = await import("./ai-agent-service");
      const event = req.body;
      
      // Handle specific events
      switch (event.type) {
        case 'checkout.session.completed':
          const session = event.data.object;
          if (session.payment_intent && session.customer && session.subscription) {
            await revenueEngineAgent.handlePaymentSuccess(
              session.payment_intent,
              session.customer,
              session.subscription
            );
          }
          break;
        case 'payment_intent.succeeded':
          const paymentIntent = event.data.object;
          console.log(`[STRIPE] Payment intent succeeded: ${paymentIntent.id}`);
          break;
        case 'customer.subscription.created':
          console.log(`[STRIPE] Subscription created: ${event.data.object.id}`);
          break;
        default:
          console.log(`[STRIPE] Unhandled event type: ${event.type}`);
      }
      
      res.json({ received: true });
    } catch (error: any) {
      console.error("Error handling Stripe webhook:", error);
      res.status(500).json({ error: error.message || "Webhook handler failed" });
    }
  });

  // ============================================
  // Stripe Integration Status & Management
  // ============================================
  
  // Get Stripe connection status and plan configuration
  app.get("/api/stripe/status", async (_req, res) => {
    try {
      const { getStripeStatus } = await import("./stripeClient");
      const status = await getStripeStatus();
      res.json(status);
    } catch (error: any) {
      console.error("Error getting Stripe status:", error);
      res.status(500).json({ 
        connected: false, 
        mode: 'test',
        productsConfigured: false,
        plans: [],
        error: error.message 
      });
    }
  });

  // Initialize/sync Stripe products and prices
  app.post("/api/stripe/initialize-products", async (_req, res) => {
    try {
      const { initializeStripeProducts, getStripeStatus } = await import("./stripeClient");
      await initializeStripeProducts();
      const status = await getStripeStatus();
      res.json({ 
        success: true, 
        message: "Products and prices initialized successfully",
        ...status 
      });
    } catch (error: any) {
      console.error("Error initializing Stripe products:", error);
      res.status(500).json({ 
        success: false, 
        error: error.message 
      });
    }
  });

  // Get all available plans with pricing
  app.get("/api/stripe/plans", async (_req, res) => {
    try {
      const { PLAN_CONFIGS } = await import("./stripeClient");
      const plans = Object.entries(PLAN_CONFIGS).map(([key, config]) => ({
        key,
        name: config.name,
        description: config.description,
        monthlyPrice: config.monthlyPrice,
        lifetimePrice: config.lifetimePrice,
        features: config.features,
        recommended: config.recommended || false,
      }));
      res.json({ plans });
    } catch (error: any) {
      console.error("Error getting plans:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Create a checkout session
  app.post("/api/stripe/checkout", async (req, res) => {
    try {
      const { createCheckoutSession } = await import("./stripeClient");
      const { planKey, billingType, customerEmail, metadata } = req.body;
      
      if (!planKey || !billingType) {
        return res.status(400).json({ error: "planKey and billingType are required" });
      }
      
      if (!['monthly', 'lifetime'].includes(billingType)) {
        return res.status(400).json({ error: "billingType must be 'monthly' or 'lifetime'" });
      }
      
      const session = await createCheckoutSession(planKey, billingType, customerEmail, metadata);
      res.json(session);
    } catch (error: any) {
      console.error("Error creating checkout session:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Create a payment link
  app.post("/api/stripe/payment-link", async (req, res) => {
    try {
      const { createPaymentLink } = await import("./stripeClient");
      const { planKey, billingType, metadata } = req.body;
      
      if (!planKey || !billingType) {
        return res.status(400).json({ error: "planKey and billingType are required" });
      }
      
      if (!['monthly', 'lifetime'].includes(billingType)) {
        return res.status(400).json({ error: "billingType must be 'monthly' or 'lifetime'" });
      }
      
      const link = await createPaymentLink(planKey, billingType, metadata);
      res.json(link);
    } catch (error: any) {
      console.error("Error creating payment link:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get Upcoming Demos
  app.get("/api/ai-agents/demos/upcoming", async (req, res) => {
    try {
      const { aiStorage } = await import("./ai-storage");
      const demos = await aiStorage.getUpcomingDemos();
      res.json(demos);
    } catch (error: any) {
      console.error("Error getting upcoming demos:", error);
      res.status(500).json({ error: error.message || "Failed to get upcoming demos" });
    }
  });

  // Get Sales Pipeline
  app.get("/api/ai-agents/sales/pipeline", async (req, res) => {
    try {
      const { aiStorage } = await import("./ai-storage");
      const stage = req.query.stage as string | undefined;
      if (stage) {
        const sales = await aiStorage.getSalesByStage(stage);
        res.json(sales);
      } else {
        const stats = await aiStorage.getAIAgentStats();
        res.json(stats.salesPipeline);
      }
    } catch (error: any) {
      console.error("Error getting sales pipeline:", error);
      res.status(500).json({ error: error.message || "Failed to get sales pipeline" });
    }
  });

  // Get Pending Payments
  app.get("/api/ai-agents/payments/pending", async (req, res) => {
    try {
      const { aiStorage } = await import("./ai-storage");
      const payments = await aiStorage.getPendingPayments();
      res.json(payments);
    } catch (error: any) {
      console.error("Error getting pending payments:", error);
      res.status(500).json({ error: error.message || "Failed to get pending payments" });
    }
  });

  // Start AI Agent Scheduler (manual trigger)
  app.post("/api/ai-agents/scheduler/start", async (req, res) => {
    try {
      const { startAIAgentScheduler } = await import("./ai-agent-service");
      startAIAgentScheduler();
      res.json({ message: "AI Agent Scheduler started" });
    } catch (error: any) {
      console.error("Error starting AI agent scheduler:", error);
      res.status(500).json({ error: error.message || "Failed to start scheduler" });
    }
  });

  return httpServer;
}

// Helper function to generate enrichment recommendations
function generateEnrichmentRecommendations(stats: any): string[] {
  const recommendations: string[] = [];
  
  // Email recommendations
  if (stats.emailVerified < stats.withEmail * 0.5) {
    recommendations.push("Low email verification rate. Consider running the enrichment pipeline to verify more emails.");
  }
  
  // Lead scoring recommendations
  if (stats.tierA < stats.total * 0.1) {
    recommendations.push("Few Tier A leads. Focus on collecting leads with complete contact information and verified emails.");
  }
  
  // Fraud recommendations
  if (stats.highFraudRisk > stats.total * 0.1) {
    recommendations.push("High fraud risk rate. Review flagged leads and consider removing suspicious entries.");
  }
  
  // Sync recommendations
  if (stats.syncPending > 10) {
    recommendations.push(`${stats.syncPending} leads pending sync. Run the sync pipeline to update DentalLeadGenius.`);
  }
  
  // Website discovery recommendations
  if (stats.websitePending > stats.total * 0.3) {
    recommendations.push("Many leads without websites. Run the enrichment pipeline to discover websites.");
  }
  
  // Country code recommendations
  if (stats.countryUnknown > stats.total * 0.3) {
    recommendations.push("Many leads without country codes. Run the enrichment pipeline to detect countries.");
  }
  
  if (recommendations.length === 0) {
    recommendations.push("Enrichment pipeline is running optimally. No immediate actions needed.");
  }
  
  return recommendations;
}
