# Dental Maps Lead Helper

## Overview

Dental Maps Lead Helper is a productivity tool for collecting and organizing dental clinic leads from Google Maps. It's a full-stack web application with a React frontend (shadcn/ui) and an Express backend using file-based JSON storage. Key capabilities include manual lead entry, structured data viewing, and integrations for automated lead collection and synchronization with DentalLeadGenius SaaS. The project implements a production-grade sync pipeline that guarantees no leads are silently lost, with comprehensive admin/debug tools and per-lead sync status tracking.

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
*   **DentalLeadGenius Integration:** Production-grade sync pipeline with per-lead tracking (pending/synced/failed), auto-sync on save, manual bulk sync, and comprehensive diagnostics. Requires `DLG_IMPORT_URL` and `DLG_IMPORT_API_KEY`.

### Sync Pipeline Architecture

Each lead tracks its own sync status (`syncStatus`: pending/synced/failed, `syncedAt`, `syncError`). The sync service (server/sync-service.ts) provides:

*   **Per-lead tracking:** Every lead's sync status is updated individually after each sync attempt
*   **Bulk sync with fallback:** If bulk sync fails, it falls back to individual lead sync
*   **Exponential backoff:** Failed syncs are retried with increasing delays
*   **No silent failures:** All sync errors are captured and visible via API endpoints
*   **Clinic endpoint detection:** Automatically detects if DentalLeadGenius has clinic endpoints available
*   **Graceful degradation:** Syncs continue without clinic mapping when endpoints unavailable

### Clinic Mapping (Future Feature)

When DentalLeadGenius exposes clinic endpoints, leads will automatically be mapped to clinics based on city/state. Required endpoints on DentalLeadGenius:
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
*   `GET /api/sync/unsynced?limit=N` - List leads awaiting sync
*   `POST /api/sync/run-once` - Trigger manual batch sync of all pending leads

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