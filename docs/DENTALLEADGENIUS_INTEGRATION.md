# DentalLeadGenius Integration Guide

## Complete Clinic Mapping System

This document contains all the code you need to add to DentalLeadGenius to complete the clinic mapping integration with DentalMapsHelper.

## Overview

The integration enables:
1. **Automatic lead sync** - DentalMapsHelper sends leads to DentalLeadGenius
2. **Clinic mapping** - Leads are automatically assigned to clinics based on city/state
3. **Leads Library** - Synced leads are saved and ready for campaigns
4. **Campaign integration** - Campaigns can pull leads and send emails

## Required API Endpoints

Add these endpoints to your DentalLeadGenius server (e.g., in `server/external-routes.ts`):

---

### 1. Authentication Middleware

```typescript
// Middleware to authenticate external API requests
function externalApiAuth(req: Request, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-api-key'] || 
                 req.headers['authorization']?.replace('Bearer ', '');
  
  if (!apiKey) {
    return res.status(401).json({ error: 'API key required' });
  }
  
  // Validate against your stored API keys
  // For production, store keys in database with associated user/organization
  const validKey = process.env.DLG_IMPORT_API_KEY;
  
  if (apiKey !== validKey) {
    return res.status(403).json({ error: 'Invalid API key' });
  }
  
  next();
}
```

---

### 2. Lead Import Endpoint (Single Lead)

```typescript
// POST /api/external/leads/import
// Receives a single lead from DentalMapsHelper
app.post('/api/external/leads/import', externalApiAuth, async (req, res) => {
  try {
    const {
      name,           // Clinic name from DentalMapsHelper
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
      clinicId       // Optional - set if clinic endpoints are available
    } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }

    // Check for existing lead by googleMapsUrl or email (deduplication)
    let existingLead = null;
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
          status: status || 'new',
          source: source || 'DentalMapsHelper',
          clinicId: clinicId || existingLead[0].clinicId,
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
      clinicId: clinicId || null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }).returning();

    res.status(201).json({
      success: true,
      isNew: true,
      lead: newLead,
      importedCount: 1,
      updatedCount: 0,
    });
  } catch (error: any) {
    console.error('[External API] Lead import error:', error);
    res.status(500).json({ error: error.message || 'Failed to import lead' });
  }
});
```

---

### 3. Bulk Lead Import Endpoint

```typescript
// POST /api/external/leads/bulk-import
// Receives multiple leads at once for efficiency
app.post('/api/external/leads/bulk-import', externalApiAuth, async (req, res) => {
  try {
    const { leads } = req.body;

    if (!Array.isArray(leads) || leads.length === 0) {
      return res.status(400).json({ error: 'leads array is required' });
    }

    let importedCount = 0;
    let updatedCount = 0;
    let failedCount = 0;
    const results: any[] = [];

    for (const lead of leads) {
      try {
        // Check for existing lead
        let existingLead = null;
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
              status: lead.status || 'new',
              source: lead.source || 'DentalMapsHelper',
              clinicId: lead.clinicId || existingLead[0].clinicId,
              updatedAt: new Date(),
            })
            .where(eq(leadsLibrary.id, existingLead[0].id));
          updatedCount++;
          results.push({ name: lead.name, status: 'updated' });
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
            clinicId: lead.clinicId || null,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
          importedCount++;
          results.push({ name: lead.name, status: 'imported' });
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
```

---

### 4. Get All Clinics Endpoint

```typescript
// GET /api/external/clinics
// Returns all clinics for DentalMapsHelper to cache
app.get('/api/external/clinics', externalApiAuth, async (req, res) => {
  try {
    const clinics = await db.select({
      id: clinicsTable.id,
      name: clinicsTable.name,
      city: clinicsTable.city,
      state: clinicsTable.state,
    }).from(clinicsTable);

    res.json({ clinics });
  } catch (error: any) {
    console.error('[External API] Get clinics error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch clinics' });
  }
});
```

---

### 5. Create Clinic Endpoint

```typescript
// POST /api/external/clinics
// Creates a new clinic or returns existing one
app.post('/api/external/clinics', externalApiAuth, async (req, res) => {
  try {
    const { name, city, state } = req.body;

    if (!name || !city) {
      return res.status(400).json({ error: 'name and city are required' });
    }

    // Check if clinic already exists for this city/state
    const existingQuery = db.select().from(clinicsTable)
      .where(eq(clinicsTable.city, city));
    
    if (state) {
      existingQuery.where(eq(clinicsTable.state, state));
    }

    const existing = await existingQuery.limit(1);

    if (existing.length > 0) {
      return res.json({
        clinic: existing[0],
        isNew: false,
      });
    }

    // Create new clinic
    const [clinic] = await db.insert(clinicsTable).values({
      name,
      city,
      state: state || null,
      createdAt: new Date(),
      updatedAt: new Date(),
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
```

---

### 6. Clinic Lookup Endpoint

```typescript
// GET /api/external/clinics/lookup
// Finds a clinic by city/state
app.get('/api/external/clinics/lookup', externalApiAuth, async (req, res) => {
  try {
    const { city, state } = req.query;

    if (!city) {
      return res.status(400).json({ error: 'city is required' });
    }

    const query = db.select().from(clinicsTable)
      .where(eq(clinicsTable.city, String(city)));
    
    if (state) {
      query.where(eq(clinicsTable.state, String(state)));
    }

    const clinics = await query.limit(1);

    res.json({
      clinic: clinics.length > 0 ? clinics[0] : null,
    });
  } catch (error: any) {
    console.error('[External API] Clinic lookup error:', error);
    res.status(500).json({ error: error.message || 'Failed to lookup clinic' });
  }
});
```

---

## Database Schema Updates

### Leads Library Table

If you don't already have a `leadsLibrary` table, create it:

```typescript
// In your schema file (e.g., shared/schema.ts)
export const leadsLibrary = pgTable("leads_library", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  contactPerson: text("contact_person"),
  phone: text("phone"),
  email: text("email"),
  website: text("website"),
  city: text("city"),
  state: text("state"),
  country: text("country"),
  address: text("address"),
  googleMapsUrl: text("google_maps_url"),
  rating: real("rating"),
  notes: text("notes"),
  status: text("status").notNull().default("new"),
  source: text("source").notNull().default("DentalMapsHelper"),
  clinicId: integer("clinic_id").references(() => clinicsTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
```

### Clinics Table

If you don't already have a `clinics` table:

```typescript
export const clinicsTable = pgTable("clinics", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  state: text("state"),
  country: text("country"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
```

---

## Campaign Integration

### Get Leads for Campaign

```typescript
// GET /api/campaigns/:campaignId/available-leads
// Returns leads from library that can be used in a campaign
app.get('/api/campaigns/:campaignId/available-leads', authMiddleware, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { clinicId, city, status, limit = 100 } = req.query;

    let query = db.select().from(leadsLibrary);

    // Filter by clinic
    if (clinicId) {
      query = query.where(eq(leadsLibrary.clinicId, Number(clinicId)));
    }

    // Filter by city
    if (city) {
      query = query.where(eq(leadsLibrary.city, String(city)));
    }

    // Filter by status
    if (status) {
      query = query.where(eq(leadsLibrary.status, String(status)));
    }

    // Only get leads with email (required for email campaigns)
    query = query.where(isNotNull(leadsLibrary.email));

    const leads = await query.limit(Number(limit));

    res.json({
      campaignId,
      availableLeads: leads.length,
      leads,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
```

### Add Leads to Campaign

```typescript
// POST /api/campaigns/:campaignId/add-leads
// Adds leads from library to a campaign
app.post('/api/campaigns/:campaignId/add-leads', authMiddleware, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { leadIds, filters } = req.body;

    let leadsToAdd: any[] = [];

    if (leadIds && Array.isArray(leadIds)) {
      // Add specific leads by ID
      leadsToAdd = await db.select().from(leadsLibrary)
        .where(inArray(leadsLibrary.id, leadIds));
    } else if (filters) {
      // Add leads matching filters
      let query = db.select().from(leadsLibrary);
      
      if (filters.clinicId) {
        query = query.where(eq(leadsLibrary.clinicId, filters.clinicId));
      }
      if (filters.city) {
        query = query.where(eq(leadsLibrary.city, filters.city));
      }
      if (filters.status) {
        query = query.where(eq(leadsLibrary.status, filters.status));
      }
      
      // Must have email for campaigns
      query = query.where(isNotNull(leadsLibrary.email));
      
      leadsToAdd = await query.limit(filters.limit || 100);
    }

    // Create campaign_leads entries
    let addedCount = 0;
    for (const lead of leadsToAdd) {
      try {
        await db.insert(campaignLeads).values({
          campaignId: Number(campaignId),
          leadLibraryId: lead.id,
          email: lead.email,
          name: lead.name,
          status: 'pending',
          createdAt: new Date(),
        });
        addedCount++;
      } catch (err) {
        // Skip duplicates
      }
    }

    res.json({
      success: true,
      campaignId,
      addedCount,
      totalAvailable: leadsToAdd.length,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
```

---

## Environment Variables

Add these to DentalLeadGenius:

```bash
# API key for external integrations (DentalMapsHelper uses this)
DLG_IMPORT_API_KEY=9b3d8e7f-4f55-4331-84f8-709b2fc9c5b4
```

---

## Testing the Integration

### 1. Test Lead Import

```bash
curl -X POST https://dentalleadgenius.com/api/external/leads/import \
  -H "Content-Type: application/json" \
  -H "X-API-Key: 9b3d8e7f-4f55-4331-84f8-709b2fc9c5b4" \
  -d '{
    "name": "Test Dental Clinic",
    "email": "test@dental.com",
    "city": "Calgary",
    "state": "AB",
    "source": "DentalMapsHelper"
  }'
```

### 2. Test Clinic Endpoints

```bash
# Get all clinics
curl https://dentalleadgenius.com/api/external/clinics \
  -H "X-API-Key: 9b3d8e7f-4f55-4331-84f8-709b2fc9c5b4"

# Create a clinic
curl -X POST https://dentalleadgenius.com/api/external/clinics \
  -H "Content-Type: application/json" \
  -H "X-API-Key: 9b3d8e7f-4f55-4331-84f8-709b2fc9c5b4" \
  -d '{
    "name": "Calgary Dental Clinics",
    "city": "Calgary",
    "state": "AB"
  }'

# Lookup clinic
curl "https://dentalleadgenius.com/api/external/clinics/lookup?city=Calgary&state=AB" \
  -H "X-API-Key: 9b3d8e7f-4f55-4331-84f8-709b2fc9c5b4"
```

### 3. Test from DentalMapsHelper

After adding the endpoints, go to DentalMapsHelper and click **"Test Clinic Endpoints"** button. It should show "Clinic Mapping Active" if everything is working.

---

## Complete Flow

1. **DentalMapsHelper** collects leads from Google Maps
2. **Auto-sync** sends leads to `/api/external/leads/import`
3. **DentalLeadGenius** saves leads to `leads_library` table
4. **Clinic mapping** automatically assigns leads to clinics based on city/state
5. **Campaign creation** can pull leads from the library
6. **Email sending** uses the synced leads with proper email addresses

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| 401 Unauthorized | Check API key matches `DLG_IMPORT_API_KEY` |
| 404 Not Found (HTML response) | Endpoint not registered - check routes |
| Leads not syncing | Check DentalMapsHelper logs for errors |
| Clinic mapping not working | Ensure all 3 clinic endpoints are added |
| Campaign can't find leads | Make sure leads have valid email addresses |
