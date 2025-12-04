# Dental Maps Lead Helper

## Overview

Dental Maps Lead Helper is a productivity tool for collecting and organizing dental clinic leads from Google Maps. It's a full-stack web application with a React frontend (shadcn/ui) and an Express backend using file-based JSON storage. Key capabilities include manual lead entry, structured data viewing, and integrations for automated lead collection and synchronization with DentalLeadGenius SaaS. The project implements a production-grade sync pipeline that guarantees no leads are silently lost, with comprehensive admin/debug tools and per-lead sync status tracking.

## Sync Mission

**DentalMapsHelper is the Lead Collector & Sync Engine.** Its only job is to:
1. Collect REAL clinics + leads from Google Maps (no test/dummy data)
2. Clean and validate the data
3. Assign unique clinicId to each clinic
4. Sync clinics via `POST /api/external/clinics/sync`
5. Sync leads via `POST /api/external/clinics/leads/sync` with clinicId attached

**Sync Rules:**
- All leads have `marketingOptIn: true` by default
- No duplicates - update existing records only
- After every sync, confirm: "X clinics updated, Y leads synced."
- Never generate test clinics or dummy data

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

The frontend uses React 18 with TypeScript, built with Vite. It features `shadcn/ui` components based on Radix UI, styled with Tailwind CSS, following a utility-first design system. The design includes a light theme with blue/teal accents and a two-panel desktop layout that is fully responsive for mobile and tablet. State management is handled by TanStack Query for server state and React Hook Form with Zod for form validation, avoiding a global client-side state library.

### Backend Architecture

The backend is built with Express.js and TypeScript, providing a RESTful API. Data is stored using file-based JSON files (`data/leads.json`, `data/monitored_cities.json`, `data/automation_settings.json`, `data/sync_state.json`) without requiring a separate database server. The architecture is designed with a storage abstraction for potential future migration to a PostgreSQL database, utilizing Drizzle ORM schema definitions and Zod for validation. The server code is bundled with esbuild, and the client assets are built with Vite.

**Key Features:**

*   **Lead Management:** CRUD operations for leads, including filtering and CSV export.
*   **Automation Dashboard:** Manages automated lead collection from monitored cities, featuring duplicate detection and invalid lead cleaning. Requires a Google Maps API key.
*   **DentalLeadGenius Integration:** Production-grade sync pipeline with per-lead tracking (pending/synced/failed), auto-sync on save, manual bulk sync, and comprehensive diagnostics. Requires `DLG_IMPORT_URL` (set to `https://dentalleadgenius.com/api/external/clinics/leads/sync`) and `DLG_IMPORT_API_KEY`.

### Sync Pipeline Architecture

Each lead tracks its own sync status (`syncStatus`: pending/synced/failed, `syncedAt`, `syncError`). The sync service (server/sync-service.ts) provides:

*   **Per-lead tracking:** Every lead's sync status is updated individually after each sync attempt
*   **Bulk sync with fallback:** If bulk sync fails, it falls back to individual lead sync
*   **Exponential backoff:** Failed syncs are retried with increasing delays
*   **No silent failures:** All sync errors are captured and visible via API endpoints
*   **Clinic endpoint detection:** Automatically detects if DentalLeadGenius has clinic endpoints available
*   **Graceful degradation:** Syncs continue without clinic mapping when endpoints unavailable

### Clinic Sync Pipeline

DentalMapsHelper now supports syncing clinics to DentalLeadGenius before syncing leads, enabling clinic-to-lead mapping for campaign sponsorship. The sync service (server/sync-service.ts) provides:

*   **Unique Clinic Extraction:** Extracts unique clinics from leads based on googleMapsUrl or (name, city, state)
*   **Batch Clinic Sync:** Syncs clinics in batches of 50 to avoid request size limits
*   **Clinic ID Mapping:** Stores externalId -> DLG clinicId mapping for attaching to leads
*   **Auto-attach clinicId:** When syncing leads, automatically attaches the mapped clinicId if available

**Required endpoint on DentalLeadGenius:**
*   `POST /api/external/clinics/sync` - Bulk create/update clinics, returns `{ clinics: [{ externalId, clinicId }] }`

**Payload format:**
```json
{
  "clinics": [{
    "externalId": "url:https://maps.google.com/...",
    "name": "Smile Dental Clinic",
    "city": "Calgary",
    "state": "AB",
    "country": "Canada",
    "email": "info@clinic.com",
    "phone": "+1 555-123-4567",
    "websiteUrl": "https://example.com",
    "googleMapsUrl": "https://maps.google.com/..."
  }]
}
```

**Legacy clinic endpoints (still supported):**
*   `GET /api/external/clinics` - List all clinics
*   `POST /api/external/clinics` - Create a new clinic  
*   `GET /api/external/clinics/lookup` - Find clinic by city/state

The sync service includes an in-memory clinic cache to reduce API calls during bulk syncs.

### Admin/Debug Endpoints

*   `GET /api/health` - System health: db, sync config, places API status
*   `GET /api/sync/stats` - Full sync stats including clinic endpoint availability
*   `GET /api/sync/status` - Dashboard: total/synced/failed/pending lead counts
*   `GET /api/sync/test` - Connection test with diagnosis and fix suggestions
*   `POST /api/sync/test-clinics` - Test clinic endpoints on DentalLeadGenius
*   `POST /api/sync/clinics` - Sync unique clinics from leads to DentalLeadGenius
*   `POST /api/sync/full-pipeline` - Full sync: clinics first, then leads with clinicId attached
*   `POST /api/sync/force-resync-all` - Force re-sync all leads (ignores previous sync status)
*   `GET /api/sync/unsynced?limit=N` - List leads awaiting sync
*   `POST /api/sync/run-once` - Trigger manual batch sync of all pending leads
*   `POST /api/leads/cleanup-test-data` - Remove test/dummy leads (keeps only REAL clinic data)

### Next-Gen AI Enrichment Pipeline (v2)

The enrichment system has been upgraded to an enterprise-grade, fully intelligent pipeline with 6 phases:

**6-Phase Pipeline Architecture:**
1. **Phase 0 - Scheduler Broker:** Orchestrates all phases, manages batch processing
2. **Phase 1 - Website Discovery:** Multi-page discovery with contact/staff page detection, anti-blocking measures
3. **Phase 2 - Email Extraction:** Scrapes websites for mailto: links and email patterns
4. **Phase 3 - AI Email Classification:** Deterministic LLM-style scoring for authenticity, deliverability, and department type
5. **Phase 4 - Global Lead Scoring:** 0-100 score with A/B/C tier classification
6. **Phase 5 - Duplicate Detection v2:** Fuzzy matching with cluster IDs and domain redirects
7. **Phase 6 - Sync:** Conditional sync to DentalLeadGenius based on lead quality

**AI Enhancement Services:**
*   **Advanced Email Classifier (server/advanced-email-classifier.ts):** Three-tier classification with authenticity score (0-100), deliverability score (0-100), and email type detection (generic, support, personal, department, sales)
*   **Fraud Detector (server/fraud-detector-service.ts):** Detects parked domains, fake directories, mismatched categories, suspicious patterns
*   **Website Discovery (server/website-discovery-service.ts):** Multi-page scraping with contact page detection, staff page discovery, booking system detection
*   **Phone Formatter (server/phone-formatter.ts):** E.164 formatting for US/CA/UK/AU with country detection
*   **Lead Scoring Service (server/lead-scoring-service.ts):** Dynamic 0-100 scoring with AI tier classification (A: 70+, B: 40-69, C: <40)
*   **Duplicate Detector (server/duplicate-detector.ts):** Fuzzy matching with cluster IDs for grouping similar leads
*   **Enrichment Pipeline (server/enrichment-pipeline.ts):** 6-phase orchestrator with comprehensive stats and diagnostics

**Multi-Country Support:**
*   **US:** +1 formatting, state detection
*   **Canada:** +1 formatting, province detection
*   **UK:** +44 formatting
*   **Australia:** +61 formatting

**Schema Fields (AI Enrichment):**
*   `aiEmailAuthScore`: 0-100 authenticity score
*   `aiEmailDeliverabilityScore`: 0-100 deliverability score
*   `aiEmailType`: generic | support | personal | department | sales | unknown
*   `aiEmailConfidence`: 0-100 combined confidence
*   `aiLeadScore`: 0-100 global lead quality score
*   `aiLeadTier`: A | B | C tier classification
*   `aiFraudRiskScore`: 0-100 fraud risk (higher = more suspicious)
*   `fraudReasons`: JSON array of detected fraud indicators
*   `enrichmentPhase`: pending | discovery | extraction | verification | scoring | dedup | sync | complete | failed
*   `countryCode`: US | CA | UK | AU | unknown
*   `phoneFormatted`: E.164 formatted phone number
*   `duplicateClusterId`: UUID for grouping duplicate leads
*   `websiteDiscoveryStatus`: pending | discovered | failed | skipped
*   `contactPageUrl`, `staffPageUrl`, `whatsappLink`, `hasBookingSystem`, `officeHours`: Website discovery fields

**Enrichment Endpoints:**
*   `GET /api/enrichment/status` - Current pipeline status with phase metrics
*   `POST /api/enrichment/run` - Trigger full enrichment pipeline
*   `GET /api/enrichment/debug` - Comprehensive diagnostics with recommendations

**Email Extractor Endpoints (Legacy):**
*   `GET /api/email-extractor/status` - Returns status with AI enhancement stats
*   `POST /api/email-extractor/run` - Trigger email extraction

**UI Component:**
*   EmailEnrichmentPanel (client/src/components/email-enrichment-panel.tsx) - Dashboard with AI tier display (A/B/C), fraud detection metrics, multi-country stats, verified emails, and average scores

### Email Campaign Service

Automated email campaigns (server/email-campaign-service.ts):

*   **Scheduler:** Runs every 10 minutes to check for leads eligible for outreach
*   **72-hour Cooldown:** Enforces a 72-hour cooldown between emails to the same clinic
*   **Personalized Messages:** Generates clinic-specific email content with their name and city
*   **Tracking:** Logs all email sends with timestamps

### System Design Choices

*   **UI/UX:** Modern, clean interface with smooth animations, professional loading indicators, and improved accessibility. Mobile-first design principles ensure usability across devices.
*   **Data Storage:** File-based JSON for simplicity and ease of setup, with a clear path for database migration using Drizzle ORM.
*   **API Design:** RESTful endpoints for all major functionalities, including dedicated routes for lead automation and integration with DentalLeadGenius.
*   **Error Handling & Diagnostics:** Robust error messaging, toast notifications, per-lead sync error tracking, and diagnostic endpoints for troubleshooting.
*   **Configuration Validation:** Startup validation layer (server/config.ts) ensures all required environment variables are set before operations that depend on them.

## External Dependencies

*   **UI Component Libraries:** `@radix-ui/*`, `shadcn/ui`, `lucide-react`, `class-variance-authority`, `tailwind-merge`, `clsx`.
*   **Data Fetching & Forms:** `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `drizzle-zod`.
*   **Date & Time:** `date-fns`.
*   **Third-Party Integrations:**
    *   **Google Maps Places API:** Used for semi-automated lead import and automation features when `GOOGLE_MAPS_API_KEY` is configured.
    *   **DentalLeadGenius:** Integration for automatic lead synchronization, requiring `DLG_IMPORT_URL` and `DLG_IMPORT_API_KEY`.
*   **Database Adapter (Configured but Unused):** `@neondatabase/serverless`, `drizzle-orm` (for future PostgreSQL migration).