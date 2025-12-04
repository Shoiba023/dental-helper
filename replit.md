# DentalLeadGenius - Million-Dollar SaaS Platform

## Overview
DentalLeadGenius is an investor-ready SaaS platform designed for dental practices. Its core purpose is to combine AI-powered lead discovery and enrichment with a complete sales engine, including analytics, automated nurture campaigns, and demo booking. The platform supports a multi-tenant architecture and Stripe billing, targeting a subscription price range of $300-$1500/month. Key capabilities include a 24/7 AI Receptionist, automated lead collection from Google Maps, a 6-phase AI enrichment pipeline for lead scoring, and a full sales engine to drive conversions. The project's ambition is to provide a robust, scalable solution for dental practices to optimize lead generation and sales.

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