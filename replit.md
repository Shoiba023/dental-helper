# DentalMapsHelper - Lead Collection & Enrichment Pipeline

## Overview
DentalMapsHelper is a **lead pipeline tool** that collects, cleans, enriches, and syncs dental practice leads to DentalLeadGenius. 

**Core Purpose:** Collect → Clean → Enrich → Sync leads to DentalLeadGenius

**What DentalMapsHelper DOES:**
- Automated lead collection from Google Maps
- Website discovery and extraction
- Email extraction and validation
- Lead scoring and quality assessment
- Duplicate detection
- Sync leads to DentalLeadGenius API

**What DentalMapsHelper does NOT do (these are DentalLeadGenius features):**
- Patient communication / AI Receptionist
- Marketing campaigns or email sequences
- Clinic pricing, billing, or demos
- Any customer-facing features

This tool is a backend data pipeline - it feeds clean, enriched leads into DentalLeadGenius where the actual sales and patient engagement happens.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
The frontend is built with React 18 and TypeScript using Vite. It utilizes `shadcn/ui` components based on Radix UI and styled with Tailwind CSS for a utility-first design. The UI features a light theme with blue/teal accents, a two-panel desktop layout, and is fully responsive. State management relies on TanStack Query for server state and React Hook Form with Zod for form validation.

### Backend Architecture
The backend is an Express.js application written in TypeScript, providing a RESTful API. It uses file-based JSON storage (`data/*.json`) for simplicity, with an abstraction layer for future PostgreSQL migration using Drizzle ORM. Server code is bundled with esbuild.

### Key Features and Implementations
*   **Lead Management:** CRUD operations, filtering, and CSV export.
*   **Automation Dashboard:** Manages automated lead collection from monitored cities, including duplicate detection and invalid lead cleaning, requiring a Google Maps API key.
*   **DentalLeadGenius Integration:** A production-grade sync pipeline with per-lead tracking (pending/synced/failed), auto-sync, manual bulk sync, and diagnostics. Requires `DLG_IMPORT_URL` and `DLG_IMPORT_API_KEY`.
*   **Sync Pipeline:** Supports syncing clinics and leads to DentalLeadGenius. It features per-lead tracking, bulk sync with fallback, exponential backoff for retries, and comprehensive error capturing. Clinic syncing extracts unique clinics, batches them, and maps external IDs to DLG clinic IDs.
*   **Next-Gen AI Enrichment Pipeline (v2):** A 6-phase intelligent pipeline for lead quality enhancement:
    1.  **Scheduler Broker:** Orchestrates phases and batch processing.
    2.  **Website Discovery:** Multi-page discovery, contact/staff page detection.
    3.  **Email Extraction:** Scrapes websites for email patterns.
    4.  **AI Email Classification:** LLM-style scoring for authenticity, deliverability, and type.
    5.  **Global Lead Scoring:** 0-100 score with A/B/C tier classification.
    6.  **Duplicate Detection v2:** Fuzzy matching and cluster IDs.
    7.  **Sync:** Conditional sync based on lead quality.
    This pipeline includes advanced services like an Email Classifier, Fraud Detector, Website Discovery, Phone Formatter, Lead Scoring Service, and Duplicate Detector. It supports multi-country phone formatting (US, CA, UK, AU) and adds detailed AI enrichment schema fields to leads.
*   **Email Campaign Service:** Automated email campaigns with a 72-hour cooldown, personalized content, and tracking.
*   **Analytics Dashboard:** Real-time metrics on lead collection and conversion, including summary metrics, lead quality distribution, fraud detection, conversion funnel, geographic distribution, and enrichment pipeline status.
*   **Nurture Campaign Service:** Automated 5-day email sequence for lead nurturing, with a 14-day follow-up reactivation campaign.
*   **SMS/Messenger Templates:** Ready-to-use templates for multi-channel outreach.
*   **Demo Booking:** Lead capture for sales demos, including practice info, preferred dates, and categorization.
*   **Billing Service:** Stripe-ready subscription management for plans ($297, $597, $1297), free trials, checkout, portal access, and webhook handling.

### System Design Choices
*   **UI/UX:** Modern, clean interface with professional loading indicators, improved accessibility, and mobile-first design.
*   **Data Storage:** File-based JSON with a clear migration path to PostgreSQL using Drizzle ORM.
*   **API Design:** RESTful endpoints for all core functionalities.
*   **Error Handling & Diagnostics:** Robust error messaging, toast notifications, per-lead sync error tracking, and diagnostic endpoints.
*   **Configuration Validation:** Startup validation ensures required environment variables are set.

## External Dependencies

*   **UI Component Libraries:** `@radix-ui/*`, `shadcn/ui`, `lucide-react`, `class-variance-authority`, `tailwind-merge`, `clsx`.
*   **Data Fetching & Forms:** `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `drizzle-zod`.
*   **Date & Time:** `date-fns`.
*   **Third-Party Integrations:**
    *   **Google Maps Places API:** For lead import and automation.
    *   **DentalLeadGenius:** For automatic lead synchronization.
*   **Database Adapter (Configured for future use):** `@neondatabase/serverless`, `drizzle-orm`.

## Super Hybrid Enterprise Upgrade (December 2024)

### Phase 2: Million-Dollar Polish
*   **Premium Animation System:** Added comprehensive animation utilities in `index.css` including fadeIn, slideUp, slideInLeft/Right, scaleIn, pulse, shimmer, and float animations with staggered delays.
*   **Visual Enhancements:** Glass morphism effects, gradient backgrounds, status indicators, premium button styles, and card hover effects.
*   **Error Boundary:** Global error handling component (`client/src/components/error-boundary.tsx`) with friendly error display and recovery options.
*   **Product Tour:** Interactive onboarding tour (`client/src/components/product-tour.tsx`) guiding new users through platform features.
*   **Rate Limiting:** Server middleware (`server/rate-limiter.ts`) with configurable limits for standard, strict, auth, billing, and API endpoints.

### Phase 3: Enterprise Growth Features

**Multi-Tenant Architecture:**
*   **Tenant Schema:** Complete tenant data model in `shared/tenant-schema.ts` with organization accounts, subscription plans, and settings.
*   **Tenant Service:** Full CRUD operations for tenants, users, and locations in `server/tenant-service.ts`.
*   **Role-Based Access:** Owner, Admin, Staff, and Readonly roles with granular permissions.
*   **Plan Limits:** Per-plan feature limits (leads, calls, phone numbers, users, locations).

**Lead Rules Engine (`server/lead-rules-engine.ts`):**
*   **Configurable Rules:** Create rules with conditions (equals, contains, greaterThan, lessThan, exists, matches) and actions (setField, addTag, assignTier, skipSync, flag, sendAlert).
*   **Default Rules:** High score priority, fraud detection alert, verified email boost, missing website flag, low rating alert.
*   **Rule Processing:** Automatic rule evaluation on lead processing with triggering stats.

**Fraud Alert System:**
*   **Alert Types:** high_risk, suspicious_pattern, duplicate, invalid_data, domain_issue.
*   **Severity Levels:** low, medium, high, critical (auto-determined by fraud risk score).
*   **Resolution Workflow:** Mark alerts as resolved with audit trail.

**Admin Panel (`client/src/pages/admin.tsx`):**
*   **Tenant Overview:** Total tenants, active tenants, trial tenants, recent signups, by-plan breakdown.
*   **System Health:** Lead metrics, sync rate, quality distribution, service status indicators.
*   **Campaign Performance:** Active campaigns, emails sent, open rate, click rate.
*   **Billing Overview:** MRR, active subscriptions, trial conversions, plan details.

### New API Endpoints

**Admin Endpoints:**
*   `GET /api/admin/metrics` - Global platform metrics
*   `GET /api/admin/tenants` - List all tenants (with filters)
*   `POST /api/admin/tenants` - Create new tenant
*   `GET /api/admin/tenants/:tenantId` - Get tenant details
*   `PATCH /api/admin/tenants/:tenantId` - Update tenant
*   `GET /api/admin/tenants/:tenantId/users` - List tenant users
*   `POST /api/admin/tenants/:tenantId/users` - Add user to tenant
*   `GET /api/admin/tenants/:tenantId/locations` - List tenant locations
*   `POST /api/admin/tenants/:tenantId/upgrade` - Upgrade tenant plan
*   `GET /api/admin/rate-limits` - Rate limiter stats

**Rules Engine Endpoints:**
*   `GET /api/rules` - List all rules
*   `POST /api/rules` - Create new rule
*   `PATCH /api/rules/:ruleId` - Update rule
*   `DELETE /api/rules/:ruleId` - Delete rule
*   `GET /api/rules/stats` - Rule triggering statistics

**Fraud Alerts Endpoints:**
*   `GET /api/alerts` - List alerts (with filters: resolved, severity, type)
*   `POST /api/alerts/:alertId/resolve` - Resolve an alert

**Lead Scraper Agent Endpoints:**
*   `GET /api/lead-scraper/status` - Agent status, daily stats, cities pending
*   `POST /api/lead-scraper/run` - Manual collection trigger
*   `POST /api/lead-scraper/scheduler/start` - Start scheduled collection
*   `POST /api/lead-scraper/scheduler/stop` - Stop scheduled collection
*   `GET /api/lead-scraper/export` - Export leads for EMAIL SEQUENCE AGENT (JSON/CSV)
*   `GET /api/lead-scraper/export/download` - Download batch file

### Lead Scraper Agent (December 2024)

**Autonomous Lead Collection System (`server/email-extractor-service.ts`):**
*   **30-Minute Collection Cycle:** Processes 10 cities every 30 minutes
*   **Daily Target:** 2,000 leads from 100+ cities in USA and Canada
*   **122 Monitored Cities:** Major US metros + 25 Canadian cities (Toronto, Montreal, Vancouver, Calgary, etc.)
*   **Duplicate Detection:** Automatic de-duplication against existing leads
*   **Export API:** Batch export with strict email validation for EMAIL SEQUENCE AGENT

**Three Autonomous Schedulers:**
1.  **Genius Email Engine:** Runs every 10 minutes (email campaigns)
2.  **USA Lead Radar:** Runs every 10 minutes (email extraction + enrichment)
3.  **Lead Scraper Agent:** Runs every 30 minutes (lead collection from Google Maps)

### Phase-2 Ultra Optimization Mode (December 2024)

**Two-Agent Autonomous System:**
*   **HELPER Agent:** Collects 2000+ verified dental clinic emails daily from USA/Canada via Google Maps
*   **GENIUS Agent:** Sends 1666 outbound sales emails daily using a 7-day sales sequence

**Phase-2 Lead Scoring (`server/phase2-scoring.ts`):**
*   **Multi-Factor Scoring:** Website quality (0-30), years in business (0-20), review metrics (0-25), wealth score (0-15), clinic type bonus (0-10)
*   **Clinic Type Prioritization:** Multi-location groups (2.0x), implant centers (1.8x), orthodontics (1.7x), cosmetic dentistry (1.6x), pediatric (1.3x)
*   **A/B/C Tier Classification:** A = 80+, B = 50-79, C = <50

**Lead Temperature Detection (`server/lead-temperature.ts`):**
*   **Temperature Levels:** Hot (replied/booked), Warm (clicked), Cold (opened), Dead (bounced/unsubscribed)
*   **Engagement Signals:** Opens, clicks, replies, demo bookings, bounces, unsubscribes
*   **Smart Priority:** GENIUS prioritizes hot/warm leads in email sequence

**Smart Throttling (`server/smart-throttling.ts`):**
*   **Reputation Score:** 0-100 scale, dynamically adjusts sending velocity
*   **Dynamic Batch Sizing:** Starts at 116, max 150 based on reputation
*   **Auto-Pause:** Triggers on bounce rate >10% or complaint rate >0.5%
*   **Gradual Recovery:** Increases batch size by 5 per successful cycle

**Daily Performance Reporting (`server/daily-performance.ts`):**
*   **HELPER Metrics:** Leads collected, validated, duplicates removed, cities processed
*   **GENIUS Metrics:** Emails sent, opens, clicks, replies, demo bookings, bounce/unsubscribe rates
*   **7-Day Sequence Stats:** Per-day email breakdown
*   **Conversion Funnel:** Collected → Validated → Emailed → Opened → Clicked → Replied → Booked

**Phase-2 API Endpoints:**
*   `GET /api/phase2/lead/:id/score` - Get Phase-2 score for lead
*   `GET /api/phase2/lead/:id/temperature` - Get lead temperature
*   `GET /api/phase2/temperature/summary` - Temperature breakdown across all leads
*   `GET /api/phase2/throttle/status` - Throttle system status
*   `POST /api/phase2/throttle/reset` - Reset throttle to defaults
*   `GET /api/phase2/performance/daily` - Daily performance report
*   `POST /api/tracking/open/:leadId` - Record email open
*   `POST /api/tracking/click/:leadId` - Record link click
*   `POST /api/tracking/reply/:leadId` - Record reply
*   `POST /api/tracking/booking/:leadId` - Record demo booking
*   `POST /api/tracking/unsubscribe/:leadId` - Record unsubscribe

### Frontend Pages
*   `/` - Landing page with A/B headline testing
*   `/app` - Main lead management application
*   `/dashboard` - Analytics dashboard with real-time metrics
*   `/pricing` - Three-tier pricing page ($297, $597, $1297)
*   `/demo` - Demo booking with calendar integration
*   `/admin` - Global admin panel for platform management

### Documentation
All documentation is available in the `/docs` directory:
*   `analytics-dashboard.md` - Dashboard features and metrics
*   `dentist-sales-funnel.md` - 10-step sales funnel strategy
*   `clinic-onboarding.md` - Onboarding process and checklists
*   `ai-voice-agent.md` - Voice agent capabilities
*   `multi-tenant-architecture.md` - Tenant isolation design
*   `billing-architecture.md` - Stripe integration details
*   `fraud-detection.md` - Risk scoring system
*   `saas-architecture.md` - Investor-ready architecture overview