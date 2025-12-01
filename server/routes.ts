import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertLeadSchema } from "@shared/schema";
import { z } from "zod";

const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  app.get("/api/config", async (_req, res) => {
    res.json({
      hasGoogleApiKey: !!GOOGLE_MAPS_API_KEY,
    });
  });

  app.get("/api/leads", async (req, res) => {
    try {
      const city = req.query.city as string | undefined;
      const search = req.query.search as string | undefined;
      
      const leads = await storage.getAllLeads({ city, search });
      res.json(leads);
    } catch (error) {
      console.error("Error fetching leads:", error);
      res.status(500).json({ error: "Failed to fetch leads" });
    }
  });

  app.post("/api/leads", async (req, res) => {
    try {
      const validatedData = insertLeadSchema.parse(req.body);
      const lead = await storage.createLead(validatedData);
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

  return httpServer;
}
