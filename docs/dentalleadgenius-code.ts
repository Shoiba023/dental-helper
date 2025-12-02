/**
 * DENTALLEADGENIUS - Complete Integration Code
 * 
 * Copy this code into your DentalLeadGenius project to enable:
 * 1. Lead Library - stores all synced leads
 * 2. Clinic Mapping - auto-assigns leads to clinics by city/state
 * 3. Campaign Integration - pull leads into email campaigns
 * 
 * STEP 1: Add schema to your shared/schema.ts (or equivalent)
 * STEP 2: Add routes to your server (e.g., server/routes.ts)
 * STEP 3: Set DLG_IMPORT_API_KEY environment variable
 * STEP 4: Run database migration
 */

// ============================================================
// STEP 1: DATABASE SCHEMA
// Add these tables to your schema file (e.g., shared/schema.ts)
// ============================================================

import { pgTable, serial, text, integer, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Clinics table - groups leads by location
export const clinics = pgTable("clinics", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  state: text("state"),
  country: text("country"),
  isActive: text("is_active").notNull().default("true"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertClinicSchema = createInsertSchema(clinics).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertClinic = z.infer<typeof insertClinicSchema>;
export type Clinic = typeof clinics.$inferSelect;

// Lead Library - central repository for all synced leads
export const leadsLibrary = pgTable("leads_library", {
  id: serial("id").primaryKey(),
  clinicId: integer("clinic_id").references(() => clinics.id),
  name: text("name").notNull(),
  contactPerson: text("contact_person"),
  phone: text("phone"),
  email: text("email"),
  website: text("website"),
  address: text("address"),
  city: text("city"),
  state: text("state"),
  country: text("country"),
  googleMapsUrl: text("google_maps_url"),
  rating: real("rating"),
  notes: text("notes"),
  status: text("status").notNull().default("new"),
  source: text("source").notNull().default("DentalMapsHelper"),
  externalId: integer("external_id"),
  lastContactedAt: timestamp("last_contacted_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertLeadLibrarySchema = createInsertSchema(leadsLibrary).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertLeadLibrary = z.infer<typeof insertLeadLibrarySchema>;
export type LeadLibraryEntry = typeof leadsLibrary.$inferSelect;

// Campaign Leads - links campaigns to leads from library
export const campaignLeads = pgTable("campaign_leads", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull(),
  leadLibraryId: integer("lead_library_id").notNull().references(() => leadsLibrary.id),
  email: text("email").notNull(),
  name: text("name"),
  status: text("status").notNull().default("pending"),
  sentAt: timestamp("sent_at"),
  openedAt: timestamp("opened_at"),
  clickedAt: timestamp("clicked_at"),
  repliedAt: timestamp("replied_at"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});


// ============================================================
// STEP 2: API ROUTES
// Add these routes to your server (e.g., server/routes.ts)
// ============================================================

import { Request, Response, NextFunction, Express } from "express";
import { eq, and, isNotNull, inArray } from "drizzle-orm";
// import { db } from "./db"; // Your database connection

/**
 * Authentication middleware for external API requests
 * Validates the API key from DentalMapsHelper
 */
function externalApiAuth(req: Request, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-api-key'] as string || 
                 (req.headers['authorization'] as string)?.replace('Bearer ', '');
  
  if (!apiKey) {
    return res.status(401).json({ error: 'API key required' });
  }
  
  const validKey = process.env.DLG_IMPORT_API_KEY;
  
  if (!validKey) {
    console.error('[External API] DLG_IMPORT_API_KEY not configured');
    return res.status(500).json({ error: 'API key not configured on server' });
  }
  
  if (apiKey !== validKey) {
    return res.status(403).json({ error: 'Invalid API key' });
  }
  
  next();
}

/**
 * Register all external API routes for DentalMapsHelper integration
 */
export function registerExternalRoutes(app: Express, db: any) {
  
  // ─────────────────────────────────────────────────────────────
  // LEAD IMPORT ENDPOINTS
  // ─────────────────────────────────────────────────────────────
  
  /**
   * POST /api/external/leads/import
   * Receives a single lead from DentalMapsHelper
   */
  app.post('/api/external/leads/import', externalApiAuth, async (req: Request, res: Response) => {
    try {
      const {
        name,
        contactPerson,
        phone,
        email,
        website,
        city,
        state,
        country,
        address,
        googleMapsUrl,
        rating,
        notes,
        status,
        source,
        clinicId,
        externalId,
      } = req.body;

      if (!name) {
        return res.status(400).json({ error: 'name is required' });
      }

      // Check for existing lead by googleMapsUrl or email (deduplication)
      let existingLead: any[] = [];
      if (googleMapsUrl) {
        existingLead = await db.select().from(leadsLibrary)
          .where(eq(leadsLibrary.googleMapsUrl, googleMapsUrl))
          .limit(1);
      }
      if (!existingLead?.length && email) {
        existingLead = await db.select().from(leadsLibrary)
          .where(eq(leadsLibrary.email, email))
          .limit(1);
      }

      // Auto-assign clinic if not provided
      let assignedClinicId = clinicId;
      if (!assignedClinicId && city) {
        const matchingClinic = await db.select().from(clinics)
          .where(
            state 
              ? and(eq(clinics.city, city), eq(clinics.state, state))
              : eq(clinics.city, city)
          )
          .limit(1);
        
        if (matchingClinic.length > 0) {
          assignedClinicId = matchingClinic[0].id;
        }
      }

      if (existingLead?.length) {
        // Update existing lead
        const [updated] = await db.update(leadsLibrary)
          .set({
            name,
            contactPerson,
            phone,
            email,
            website,
            city,
            state,
            country,
            address,
            rating,
            notes,
            status: status || existingLead[0].status,
            source: source || 'DentalMapsHelper',
            clinicId: assignedClinicId || existingLead[0].clinicId,
            externalId: externalId || existingLead[0].externalId,
            updatedAt: new Date(),
          })
          .where(eq(leadsLibrary.id, existingLead[0].id))
          .returning();

        return res.json({
          success: true,
          isNew: false,
          lead: updated,
          importedCount: 0,
          updatedCount: 1,
          clinicAssigned: !!assignedClinicId,
        });
      }

      // Create new lead
      const [newLead] = await db.insert(leadsLibrary).values({
        name,
        contactPerson,
        phone,
        email,
        website,
        city,
        state,
        country,
        address,
        googleMapsUrl,
        rating,
        notes,
        status: status || 'new',
        source: source || 'DentalMapsHelper',
        clinicId: assignedClinicId || null,
        externalId: externalId || null,
      }).returning();

      res.status(201).json({
        success: true,
        isNew: true,
        lead: newLead,
        importedCount: 1,
        updatedCount: 0,
        clinicAssigned: !!assignedClinicId,
      });
    } catch (error: any) {
      console.error('[External API] Lead import error:', error);
      res.status(500).json({ error: error.message || 'Failed to import lead' });
    }
  });

  /**
   * POST /api/external/leads/bulk-import
   * Receives multiple leads at once for efficiency
   */
  app.post('/api/external/leads/bulk-import', externalApiAuth, async (req: Request, res: Response) => {
    try {
      const { leads } = req.body;

      if (!Array.isArray(leads) || leads.length === 0) {
        return res.status(400).json({ error: 'leads array is required' });
      }

      let importedCount = 0;
      let updatedCount = 0;
      let failedCount = 0;
      const results: any[] = [];

      // Cache clinics for faster lookup
      const allClinics = await db.select().from(clinics);
      const clinicsByCity = new Map<string, any>();
      for (const clinic of allClinics) {
        const key = `${clinic.city}-${clinic.state || ''}`.toLowerCase();
        clinicsByCity.set(key, clinic);
      }

      for (const lead of leads) {
        try {
          // Check for existing lead
          let existingLead: any[] = [];
          if (lead.googleMapsUrl) {
            existingLead = await db.select().from(leadsLibrary)
              .where(eq(leadsLibrary.googleMapsUrl, lead.googleMapsUrl))
              .limit(1);
          }
          if (!existingLead?.length && lead.email) {
            existingLead = await db.select().from(leadsLibrary)
              .where(eq(leadsLibrary.email, lead.email))
              .limit(1);
          }

          // Auto-assign clinic
          let assignedClinicId = lead.clinicId;
          if (!assignedClinicId && lead.city) {
            const key = `${lead.city}-${lead.state || ''}`.toLowerCase();
            const matchingClinic = clinicsByCity.get(key);
            if (matchingClinic) {
              assignedClinicId = matchingClinic.id;
            }
          }

          if (existingLead?.length) {
            // Update
            await db.update(leadsLibrary)
              .set({
                name: lead.name,
                contactPerson: lead.contactPerson,
                phone: lead.phone,
                email: lead.email,
                website: lead.website,
                city: lead.city,
                state: lead.state,
                country: lead.country,
                address: lead.address,
                rating: lead.rating,
                notes: lead.notes,
                status: lead.status || existingLead[0].status,
                source: lead.source || 'DentalMapsHelper',
                clinicId: assignedClinicId || existingLead[0].clinicId,
                externalId: lead.externalId || existingLead[0].externalId,
                updatedAt: new Date(),
              })
              .where(eq(leadsLibrary.id, existingLead[0].id));
            updatedCount++;
            results.push({ name: lead.name, status: 'updated', clinicAssigned: !!assignedClinicId });
          } else {
            // Insert
            await db.insert(leadsLibrary).values({
              name: lead.name,
              contactPerson: lead.contactPerson,
              phone: lead.phone,
              email: lead.email,
              website: lead.website,
              city: lead.city,
              state: lead.state,
              country: lead.country,
              address: lead.address,
              googleMapsUrl: lead.googleMapsUrl,
              rating: lead.rating,
              notes: lead.notes,
              status: lead.status || 'new',
              source: lead.source || 'DentalMapsHelper',
              clinicId: assignedClinicId || null,
              externalId: lead.externalId || null,
            });
            importedCount++;
            results.push({ name: lead.name, status: 'imported', clinicAssigned: !!assignedClinicId });
          }
        } catch (err: any) {
          failedCount++;
          results.push({ name: lead.name, status: 'failed', error: err.message });
        }
      }

      res.json({
        success: failedCount === 0,
        importedCount,
        updatedCount,
        failedCount,
        totalProcessed: leads.length,
        results,
      });
    } catch (error: any) {
      console.error('[External API] Bulk import error:', error);
      res.status(500).json({ error: error.message || 'Failed to bulk import leads' });
    }
  });

  // ─────────────────────────────────────────────────────────────
  // CLINIC ENDPOINTS (Required for clinic mapping)
  // ─────────────────────────────────────────────────────────────

  /**
   * GET /api/external/clinics
   * Returns all clinics for DentalMapsHelper to cache
   */
  app.get('/api/external/clinics', externalApiAuth, async (_req: Request, res: Response) => {
    try {
      const allClinics = await db.select({
        id: clinics.id,
        name: clinics.name,
        city: clinics.city,
        state: clinics.state,
      }).from(clinics);

      res.json({ clinics: allClinics });
    } catch (error: any) {
      console.error('[External API] Get clinics error:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch clinics' });
    }
  });

  /**
   * POST /api/external/clinics
   * Creates a new clinic or returns existing one
   */
  app.post('/api/external/clinics', externalApiAuth, async (req: Request, res: Response) => {
    try {
      const { name, city, state, country } = req.body;

      if (!name || !city) {
        return res.status(400).json({ error: 'name and city are required' });
      }

      // Check if clinic already exists for this city/state
      const existing = await db.select().from(clinics)
        .where(
          state 
            ? and(eq(clinics.city, city), eq(clinics.state, state))
            : eq(clinics.city, city)
        )
        .limit(1);

      if (existing.length > 0) {
        return res.json({
          clinic: existing[0],
          isNew: false,
        });
      }

      // Create new clinic
      const [clinic] = await db.insert(clinics).values({
        name,
        city,
        state: state || null,
        country: country || null,
      }).returning();

      res.status(201).json({
        clinic,
        isNew: true,
      });
    } catch (error: any) {
      console.error('[External API] Create clinic error:', error);
      res.status(500).json({ error: error.message || 'Failed to create clinic' });
    }
  });

  /**
   * GET /api/external/clinics/lookup
   * Finds a clinic by city/state
   */
  app.get('/api/external/clinics/lookup', externalApiAuth, async (req: Request, res: Response) => {
    try {
      const { city, state } = req.query;

      if (!city) {
        return res.status(400).json({ error: 'city is required' });
      }

      const matchingClinics = await db.select().from(clinics)
        .where(
          state 
            ? and(eq(clinics.city, String(city)), eq(clinics.state, String(state)))
            : eq(clinics.city, String(city))
        )
        .limit(1);

      res.json({
        clinic: matchingClinics.length > 0 ? matchingClinics[0] : null,
      });
    } catch (error: any) {
      console.error('[External API] Clinic lookup error:', error);
      res.status(500).json({ error: error.message || 'Failed to lookup clinic' });
    }
  });

  // ─────────────────────────────────────────────────────────────
  // LEAD LIBRARY ENDPOINTS (Internal use)
  // ─────────────────────────────────────────────────────────────

  /**
   * GET /api/leads-library
   * Returns all leads in the library with optional filtering
   */
  app.get('/api/leads-library', async (req: Request, res: Response) => {
    try {
      const { clinicId, city, state, status, source, limit = 100, offset = 0 } = req.query;

      let query = db.select().from(leadsLibrary);

      // Apply filters
      const conditions: any[] = [];
      if (clinicId) conditions.push(eq(leadsLibrary.clinicId, Number(clinicId)));
      if (city) conditions.push(eq(leadsLibrary.city, String(city)));
      if (state) conditions.push(eq(leadsLibrary.state, String(state)));
      if (status) conditions.push(eq(leadsLibrary.status, String(status)));
      if (source) conditions.push(eq(leadsLibrary.source, String(source)));

      if (conditions.length > 0) {
        query = query.where(and(...conditions));
      }

      const leads = await query
        .limit(Number(limit))
        .offset(Number(offset));

      // Get total count
      const countResult = await db.select().from(leadsLibrary);
      
      res.json({
        leads,
        total: countResult.length,
        limit: Number(limit),
        offset: Number(offset),
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * PATCH /api/leads-library/:id
   * Updates a lead's status or other fields
   */
  app.patch('/api/leads-library/:id', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const updates = req.body;

      const [updated] = await db.update(leadsLibrary)
        .set({
          ...updates,
          updatedAt: new Date(),
        })
        .where(eq(leadsLibrary.id, Number(id)))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Lead not found' });
      }

      res.json({ lead: updated });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ─────────────────────────────────────────────────────────────
  // CAMPAIGN INTEGRATION ENDPOINTS
  // ─────────────────────────────────────────────────────────────

  /**
   * GET /api/campaigns/:campaignId/available-leads
   * Returns leads from library that can be used in a campaign
   */
  app.get('/api/campaigns/:campaignId/available-leads', async (req: Request, res: Response) => {
    try {
      const { campaignId } = req.params;
      const { clinicId, city, status, limit = 100 } = req.query;

      const conditions: any[] = [isNotNull(leadsLibrary.email)];
      
      if (clinicId) conditions.push(eq(leadsLibrary.clinicId, Number(clinicId)));
      if (city) conditions.push(eq(leadsLibrary.city, String(city)));
      if (status) conditions.push(eq(leadsLibrary.status, String(status)));

      const leads = await db.select().from(leadsLibrary)
        .where(and(...conditions))
        .limit(Number(limit));

      res.json({
        campaignId,
        availableLeads: leads.length,
        leads,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * POST /api/campaigns/:campaignId/add-leads
   * Adds leads from library to a campaign
   */
  app.post('/api/campaigns/:campaignId/add-leads', async (req: Request, res: Response) => {
    try {
      const { campaignId } = req.params;
      const { leadIds, filters } = req.body;

      let leadsToAdd: any[] = [];

      if (leadIds && Array.isArray(leadIds) && leadIds.length > 0) {
        // Add specific leads by ID
        leadsToAdd = await db.select().from(leadsLibrary)
          .where(and(
            inArray(leadsLibrary.id, leadIds),
            isNotNull(leadsLibrary.email)
          ));
      } else if (filters) {
        // Add leads matching filters
        const conditions: any[] = [isNotNull(leadsLibrary.email)];
        
        if (filters.clinicId) conditions.push(eq(leadsLibrary.clinicId, filters.clinicId));
        if (filters.city) conditions.push(eq(leadsLibrary.city, filters.city));
        if (filters.status) conditions.push(eq(leadsLibrary.status, filters.status));
        
        leadsToAdd = await db.select().from(leadsLibrary)
          .where(and(...conditions))
          .limit(filters.limit || 100);
      }

      // Create campaign_leads entries
      let addedCount = 0;
      for (const lead of leadsToAdd) {
        try {
          // Check if already added
          const existing = await db.select().from(campaignLeads)
            .where(and(
              eq(campaignLeads.campaignId, Number(campaignId)),
              eq(campaignLeads.leadLibraryId, lead.id)
            ))
            .limit(1);

          if (existing.length === 0) {
            await db.insert(campaignLeads).values({
              campaignId: Number(campaignId),
              leadLibraryId: lead.id,
              email: lead.email,
              name: lead.name,
              status: 'pending',
            });
            addedCount++;
          }
        } catch (err) {
          // Skip errors (duplicates, etc.)
        }
      }

      res.json({
        success: true,
        campaignId: Number(campaignId),
        addedCount,
        totalAvailable: leadsToAdd.length,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * GET /api/campaigns/:campaignId/leads
   * Returns leads attached to a campaign
   */
  app.get('/api/campaigns/:campaignId/leads', async (req: Request, res: Response) => {
    try {
      const { campaignId } = req.params;
      const { status, limit = 100, offset = 0 } = req.query;

      const conditions: any[] = [eq(campaignLeads.campaignId, Number(campaignId))];
      if (status) conditions.push(eq(campaignLeads.status, String(status)));

      const leads = await db.select().from(campaignLeads)
        .where(and(...conditions))
        .limit(Number(limit))
        .offset(Number(offset));

      res.json({
        campaignId: Number(campaignId),
        total: leads.length,
        leads,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  console.log('[DentalLeadGenius] External API routes registered');
}


// ============================================================
// STEP 3: REGISTER ROUTES IN YOUR SERVER
// Add this to your main server file (e.g., server/index.ts)
// ============================================================

/*
import { registerExternalRoutes } from './external-routes';
import { db } from './db';

// After creating your Express app:
registerExternalRoutes(app, db);
*/


// ============================================================
// STEP 4: ENVIRONMENT VARIABLES
// Add this to your .env or Replit Secrets
// ============================================================

/*
DLG_IMPORT_API_KEY=9b3d8e7f-4f55-4331-84f8-709b2fc9c5b4
*/


// ============================================================
// STEP 5: RUN DATABASE MIGRATION
// After adding the schema, run your migration command
// ============================================================

/*
npx drizzle-kit push
# or
npx drizzle-kit generate && npx drizzle-kit migrate
*/
