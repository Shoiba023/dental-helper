import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertLeadSchema, updateLeadSchema, insertMonitoredCitySchema } from "@shared/schema";
import { z } from "zod";
import { syncLeadToDLG, bulkSyncLeadsToDLG, getSyncStatus, isSyncConfigured } from "./sync-service";

const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

async function runAutomationForCity(cityId: number): Promise<{ newLeads: number; duplicatesSkipped: number }> {
  if (!GOOGLE_MAPS_API_KEY) {
    throw new Error("Google Maps API key not configured");
  }

  const city = await storage.getMonitoredCity(cityId);
  if (!city) {
    throw new Error("City not found");
  }

  const searchQuery = `${city.searchQuery} in ${city.cityName}`;
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(searchQuery)}&key=${GOOGLE_MAPS_API_KEY}`;
  
  const response = await fetch(url);
  const data = await response.json();
  
  if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
    throw new Error(`Google Places API error: ${data.status}`);
  }

  if (!data.results || data.results.length === 0) {
    await storage.updateMonitoredCity(cityId, {
      lastRunAt: new Date(),
      nextRunAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    return { newLeads: 0, duplicatesSkipped: 0 };
  }

  let newLeadsCount = 0;
  let duplicatesSkipped = 0;

  for (const place of data.results) {
    const googleMapsUrl = `https://www.google.com/maps/place/?q=place_id:${place.place_id}`;
    
    const existingLead = await storage.checkDuplicate(null, null, googleMapsUrl, place.name);
    if (existingLead) {
      duplicatesSkipped++;
      continue;
    }

    await storage.createLead({
      clinicName: place.name,
      address: place.formatted_address || null,
      city: city.cityName,
      country: city.country || null,
      googleMapsUrl,
      rating: place.rating || null,
      phone: null,
      email: null,
      website: null,
      contactPerson: null,
      notes: `Auto-collected from ${city.cityName}`,
      source: "Auto-Collection",
      status: "new",
    });
    newLeadsCount++;
  }

  await storage.updateMonitoredCity(cityId, {
    lastRunAt: new Date(),
    nextRunAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    leadsFound: (city.leadsFound || 0) + newLeadsCount,
  });

  return { newLeads: newLeadsCount, duplicatesSkipped };
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  app.get("/api/config", async (_req, res) => {
    const syncStatus = getSyncStatus();
    res.json({
      hasGoogleApiKey: !!GOOGLE_MAPS_API_KEY,
      syncConfigured: syncStatus.configured,
    });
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
      
      let syncResult = null;
      if (isSyncConfigured()) {
        syncResult = await syncLeadToDLG(lead);
        if (!syncResult.success) {
          console.warn("Lead saved locally but sync to DentalLeadGenius failed:", syncResult.error);
        }
      }
      
      res.status(201).json({ 
        ...lead, 
        syncStatus: syncResult ? (syncResult.success ? "synced" : "failed") : "not_configured",
        syncError: syncResult?.error || null,
      });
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
      
      let syncResult = null;
      if (isSyncConfigured()) {
        syncResult = await syncLeadToDLG(lead);
        if (!syncResult.success) {
          console.warn("Lead updated locally but sync to DentalLeadGenius failed:", syncResult.error);
        }
      }
      
      res.json({ 
        ...lead, 
        syncStatus: syncResult ? (syncResult.success ? "synced" : "failed") : "not_configured",
        syncError: syncResult?.error || null,
      });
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
      const { query, city } = req.body;
      
      if (!query || !city) {
        return res.status(400).json({ 
          error: "Query and city are required" 
        });
      }

      const searchQuery = `${query} in ${city}`;
      const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(searchQuery)}&key=${GOOGLE_MAPS_API_KEY}`;
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
        console.error("Google Places API error:", data);
        return res.status(500).json({ 
          error: `Google Places API error: ${data.status}` 
        });
      }

      if (!data.results || data.results.length === 0) {
        return res.json({ count: 0, message: "No results found" });
      }

      const leadsToCreate = data.results.map((place: any) => ({
        clinicName: place.name,
        address: place.formatted_address || null,
        city: city,
        country: null,
        googleMapsUrl: `https://www.google.com/maps/place/?q=place_id:${place.place_id}`,
        rating: place.rating || null,
        phone: null,
        email: null,
        website: null,
        contactPerson: null,
        notes: null,
        source: "Google Places API",
      }));

      const createdLeads = await storage.createManyLeads(leadsToCreate);
      
      res.json({ 
        count: createdLeads.length, 
        message: `Successfully imported ${createdLeads.length} leads` 
      });
    } catch (error) {
      console.error("Error importing from Google Places:", error);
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
        message: `Found ${result.newLeads} new leads, skipped ${result.duplicatesSkipped} duplicates`,
      });
    } catch (error: any) {
      console.error("Error running automation:", error);
      res.status(500).json({ error: error.message || "Failed to run automation" });
    }
  });

  app.post("/api/automation/run-all", async (_req, res) => {
    try {
      const cities = await storage.getMonitoredCities();
      const activeCities = cities.filter(c => c.isActive === "true");
      
      let totalNewLeads = 0;
      let totalDuplicates = 0;
      const results: { city: string; newLeads: number; duplicatesSkipped: number }[] = [];

      for (const city of activeCities) {
        try {
          const result = await runAutomationForCity(city.id);
          totalNewLeads += result.newLeads;
          totalDuplicates += result.duplicatesSkipped;
          results.push({
            city: city.cityName,
            newLeads: result.newLeads,
            duplicatesSkipped: result.duplicatesSkipped,
          });
        } catch (err: any) {
          results.push({
            city: city.cityName,
            newLeads: 0,
            duplicatesSkipped: 0,
          });
        }
      }

      await storage.updateAutomationSettings({
        lastGlobalRunAt: new Date(),
        nextGlobalRunAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      res.json({
        success: true,
        totalNewLeads,
        totalDuplicates,
        citiesProcessed: activeCities.length,
        results,
        message: `Processed ${activeCities.length} cities, found ${totalNewLeads} new leads`,
      });
    } catch (error: any) {
      console.error("Error running automation for all cities:", error);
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

  return httpServer;
}
