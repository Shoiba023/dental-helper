# Dental Maps Lead Helper

## Overview

Dental Maps Lead Helper is a productivity tool designed to help users collect and organize dental clinic leads from Google Maps. The application provides a clean, efficient interface for manually entering lead information and viewing collected data in a structured table format. Built as a full-stack web application, it features a React frontend with shadcn/ui components and an Express backend with file-based JSON storage.

## Recent Changes (Dec 2024)

### DentalLeadGenius Integration (NEW)
- **One-Way Sync:** Leads from Maps Helper automatically sync to DentalLeadGenius SaaS for campaign management
- **Auto-Sync on Save:** When you add or update a lead, it's automatically pushed to DLG
- **Manual Bulk Sync:** "Sync to DentalLeadGenius" button syncs all leads at once
- **Status Indicator:** Instructions panel shows when sync is active
- **Environment Variables Required:**
  - `DLG_IMPORT_URL`: The DentalLeadGenius API endpoint (e.g., `https://your-dlg-app.replit.app/api/leads/import`)
  - `DLG_IMPORT_API_KEY`: Your API key matching `IMPORT_API_KEY` in DentalLeadGenius

### Lead Collection Automation Add-on
- **Automation Dashboard:** New panel at top of main area for managing automated lead collection
- **City Monitoring:** Add/remove cities to monitor for dental clinic leads
- **Run Controls:** Manual "Run Now" button to collect leads from all monitored cities, plus per-city run buttons
- **Duplicate Detection:** Smart matching using normalized clinic name, phone digits, website, and Google Maps URL
- **Auto-Cleaning:** "Clean Invalid Leads" button removes leads missing required fields
- **Scheduler Tracking:** Shows last run time and next scheduled run (24-hour refresh cycle)
- **Requires Google Maps API Key:** Automation features only appear when GOOGLE_MAPS_API_KEY is configured

### Final Polish Upgrade
- Smooth button press animations (scale transform on click)
- Fade-in animations for cards and tables
- Modern error message styling with AlertCircle icons and red borders
- Professional loading spinner component for async operations
- Pagination support for large lead lists (25 per page with smart page controls)
- Improved toast notifications with shadow and rounded styling
- Accessibility improvements (aria-invalid on required inputs)

### Mobile Optimization
- Larger touch targets (min-h-11 = 44px on all inputs/buttons)
- Full-width dialog buttons on small screens
- Responsive pagination controls
- Simplified "How to Add Leads" instructions to 4 clear steps
- Enhanced CSV import to skip empty rows and show import summary with counts
- All forms, dialogs, and filters are mobile-friendly

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework & Build System:**
- React 18 with TypeScript for type-safe component development
- Vite as the build tool and development server for fast hot module replacement
- Wouter for lightweight client-side routing (single-page application with home and 404 routes)

**UI Component System:**
- shadcn/ui component library (New York style variant) built on Radix UI primitives
- Tailwind CSS for utility-first styling with custom design tokens
- Design follows a "utility-first design system" inspired by Linear's typography and Notion's layouts
- Light theme with blue/teal accent colors for professional, clinical context
- Two-panel desktop layout (400px fixed left panel for instructions, flexible right panel for forms/data)
- Responsive design with mobile/tablet breakpoint at 768px

**State Management:**
- TanStack Query (React Query) for server state management and data fetching
- React Hook Form with Zod validation for form state and validation
- No global client state management library - component-level state with hooks

**Key UI Patterns:**
- Form-driven data entry with real-time validation
- Table-based data display with filtering capabilities
- Toast notifications for user feedback
- Helper panels with instructions and search URL generators

### Backend Architecture

**Server Framework:**
- Express.js with TypeScript for the HTTP server
- Custom middleware for JSON request parsing and logging
- RESTful API design pattern

**API Endpoints:**
- `GET /api/config` - Returns configuration (Google API key availability, sync status)
- `GET /api/leads` - Retrieves all leads with optional city/search filtering
- `POST /api/leads` - Creates a new lead with Zod schema validation (auto-syncs to DLG if configured)
- `PUT /api/leads/:id` - Updates an existing lead (auto-syncs to DLG if configured)
- `DELETE /api/leads/:id` - Deletes a lead
- `POST /api/leads/clean` - Auto-clean invalid leads missing required fields
- `POST /api/leads/sync-all` - Bulk sync all leads to DentalLeadGenius
- `POST /api/leads/:id/sync` - Sync a single lead to DentalLeadGenius
- `POST /api/import/google-places` - Imports leads from Google Places API (requires GOOGLE_MAPS_API_KEY)
- `GET /api/leads/export.csv` - Exports all leads as a CSV file download

**Automation API Endpoints:**
- `GET /api/automation/cities` - List monitored cities for auto-collection
- `POST /api/automation/cities` - Add a city to monitor
- `DELETE /api/automation/cities/:id` - Remove a city from monitoring
- `POST /api/automation/cities/:id/run` - Run collection for specific city
- `POST /api/automation/run-all` - Run collection for all monitored cities
- `GET /api/automation/settings` - Get automation settings (last run, next run times)

**Data Storage:**
- File-based JSON storage in `data/` directory:
  - `data/leads.json` - All collected dental clinic leads
  - `data/monitored_cities.json` - Cities configured for auto-collection
  - `data/automation_settings.json` - Scheduler settings (last run, next run times)
- In-memory data structures with file persistence
- No database server required - simple read/write file operations
- Storage abstraction through `IStorage` interface for potential future database migration

**Data Schema (Drizzle ORM):**
The application uses Drizzle ORM schema definitions but currently implements file-based storage. The schema is PostgreSQL-ready for future migration:
- `leads` table with fields: id, clinicName, contactPerson, phone, email, website, address, city, country, googleMapsUrl, rating, notes, source, createdAt
- `users` table (authentication scaffold - not actively used)
- Zod schemas generated from Drizzle schemas for runtime validation

**Build & Deployment:**
- esbuild bundles the server code into a single CommonJS file (`dist/index.cjs`)
- Vite builds the client into static assets (`dist/public`)
- Production mode serves pre-built static files
- Development mode uses Vite middleware for HMR

### External Dependencies

**UI Component Libraries:**
- @radix-ui/* - Headless UI primitives (accordion, dialog, dropdown, popover, etc.)
- shadcn/ui - Pre-built component system on top of Radix
- lucide-react - Icon library
- class-variance-authority - Type-safe component variants
- tailwind-merge & clsx - Utility class merging

**Data Fetching & Forms:**
- @tanstack/react-query - Server state management
- react-hook-form - Form state and validation
- @hookform/resolvers - Zod resolver for form validation
- zod - Schema validation library
- drizzle-zod - Zod schema generation from Drizzle schemas

**Date & Time:**
- date-fns - Date formatting and manipulation

**Development Tools:**
- @replit/vite-plugin-* - Replit-specific development plugins (error modal, cartographer, dev banner)
- TypeScript - Type checking and compilation
- Drizzle Kit - Database migrations (configured for PostgreSQL but not currently used)

**Database Adapter (Ready but Unused):**
- @neondatabase/serverless - Neon Postgres serverless driver
- drizzle-orm - TypeScript ORM with PostgreSQL dialect configured
- The application is architected to support PostgreSQL through Drizzle but currently uses file-based storage

**Third-Party Integrations:**
- Google Maps Places API - Set `GOOGLE_MAPS_API_KEY` environment variable to enable semi-automated lead import
- When API key is configured, a "Google Places API Import" panel appears in the UI for bulk fetching dental clinic leads
- DentalLeadGenius - Set `DLG_IMPORT_URL` and `DLG_IMPORT_API_KEY` to enable automatic lead sync to DLG SaaS

**DentalLeadGenius Sync Service (`server/sync-service.ts`):**
- `isSyncConfigured()` - Check if sync environment variables are set
- `syncLeadToDLG(lead)` - Sync a single lead to DentalLeadGenius API with retry logic
- `bulkSyncLeadsToDLG(leads)` - Bulk sync all leads to DentalLeadGenius API with retry logic
- `syncLeadsAfterImport(leads)` - Background sync triggered after Places import
- `getSyncStatus()` - Get current sync configuration status
- Status mapping: new→New, contacted→Contacted, qualified→Qualified, not_interested→NotInterested
- Features: Exponential backoff retry (3 attempts), comprehensive logging, typed payloads

**Session Management (Configured but Unused):**
- express-session with connect-pg-simple store (PostgreSQL session storage)
- Authentication infrastructure present but not actively implemented in current routes

---

## Developer Guide: Imports and Sync

### Where is the Places Import Job?

**Location:** `server/routes.ts`

**Manual Import Endpoint:** `POST /api/import/google-places`
- Accepts `{ query, city, country }` in request body
- Calls Google Places Text Search API
- Fetches phone/website via Place Details API for each result
- Saves leads to `data/leads.json` via storage layer
- Automatically syncs new leads to DentalLeadGenius (if configured)

**Automation Function:** `runAutomationForCity(cityId)`
- Called by `POST /api/automation/cities/:id/run` or `POST /api/automation/run-all`
- Uses city's configured search query (e.g., "dental clinic")
- Includes duplicate detection before saving
- Triggers background DLG sync for new leads

### Where is the DentalLeadGenius Sync Code?

**Location:** `server/sync-service.ts`

**Key Functions:**
```typescript
// Check if sync is configured
isSyncConfigured(): boolean

// Sync single lead (used on create/update)
syncLeadToDLG(lead: Lead): Promise<SyncResult>

// Sync multiple leads (used for bulk operations)
bulkSyncLeadsToDLG(leads: Lead[]): Promise<BulkSyncResult>

// Background sync after import (fire-and-forget)
syncLeadsAfterImport(leads: Lead[]): Promise<void>
```

**Features:**
- Retry with exponential backoff (1s, 2s, 4s)
- Maximum 3 retry attempts
- Bearer token authentication
- Comprehensive error logging

### Verifying Imports and Syncs in Logs

**Log Prefixes:**
- `[PLACES-API]` - Google Places API operations
- `[DLG-SYNC]` - DentalLeadGenius sync operations

**Example Log Output:**
```
[2024-12-02T10:30:00.000Z] [PLACES-API] [INFO] Starting manual Places import {"query":"dentist","city":"Calgary"}
[2024-12-02T10:30:01.000Z] [PLACES-API] [INFO] Found 20 places {"query":"dentist","city":"Calgary"}
[2024-12-02T10:30:05.000Z] [PLACES-API] [INFO] Import completed {"totalResults":20,"savedCount":15,"city":"Calgary"}
[2024-12-02T10:30:05.000Z] [DLG-SYNC] [INFO] Starting bulk sync {"leadCount":15}
[2024-12-02T10:30:06.000Z] [DLG-SYNC] [INFO] Bulk sync successful {"importedCount":15,"updatedCount":0}
```

**What to Look For:**
- `Starting automation run for city` - Automation job started
- `Found X places from Google Places API` - API returned results
- `Automation run completed` - Job finished with stats
- `Starting bulk sync` - DLG sync initiated
- `Bulk sync successful` - Sync completed
- Any `[ERROR]` or `[WARN]` entries indicate issues

### Environment Variables

| Variable | Description |
|----------|-------------|
| `GOOGLE_MAPS_API_KEY` | Google Places API key (enables automation) |
| `DLG_IMPORT_URL` | DentalLeadGenius import endpoint |
| `DLG_IMPORT_API_KEY` | API key for DLG authentication |