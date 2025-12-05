# DentalMapsHelper - Lead Collection & AI Sales Automation Pipeline

## Overview
DentalMapsHelper is a fully autonomous five-agent lead automation system operating 24/7 across USA and Canada:

**Lead Collection Agents:**
- **HELPER Agent** - Discovers and collects verified dental clinic leads from 240 cities (160 USA + 80 Canada, population 50k+) via Google Maps with Phase-2 scoring, targeting 2000 high-quality leads per day.
- **GENIUS Agent** - Sends 1666 outbound sales emails daily using a 7-day personalized sequence.

**AI Sales Automation Agents (NEW):**
- **AI Demo Booking Agent** - Qualifies leads via AI conversations and books Zoom demos via Google Calendar integration.
- **AI High-Ticket Closer** - Runs personalized sales conversations, handles objections, and closes $997/$2497 deals.
- **AI Revenue Engine** - Processes Stripe payments, manages client onboarding, subscription handling, and schedules upsells.

The system features automatic city discovery with persistent tracking - when leads run low, HELPER discovers new cities, never repeating visited cities, continuously expanding coverage with fair rotation across all cities.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
The frontend is built with React 18, TypeScript, and Vite. It leverages `shadcn/ui` components (based on Radix UI) and Tailwind CSS for a utility-first design, featuring a light theme with blue/teal accents. The UI is responsive, offers a two-panel desktop layout, and uses TanStack Query for server state management and React Hook Form with Zod for form validation.

### Backend Architecture
The backend is an Express.js application written in TypeScript, providing a RESTful API. It uses file-based JSON storage for simplicity, with an abstraction layer facilitating a future migration to PostgreSQL using Drizzle ORM. Server code is bundled with esbuild.

### Key Features and Implementations
*   **AI Sales Automation System (NEW):** Complete sales pipeline from lead qualification to payment and onboarding:
    *   **AI Demo Booking Agent** - OpenAI-powered conversation agent that qualifies leads, answers questions, and books Zoom demos via Google Calendar integration.
    *   **AI High-Ticket Closer** - Sales conversation AI that handles objections, presents plans ($997 Starter / $2497 Elite), and generates Stripe payment links.
    *   **AI Revenue Engine** - Stripe payment processing, automated onboarding, and scheduled upsells (Day 7: Elite upgrade, Automation booster; Day 14: Patient reactivation).
    *   **Reminder System** - Automated demo reminders (T-24h, T-1h, T-10min) and payment follow-ups (6h, 24h, 48h).
    *   **PostgreSQL Database** - Drizzle ORM storage for conversations, demo bookings, sales pipeline, payments, onboarding, and upsell tracking.
*   **Lead Management:** Comprehensive CRUD operations for leads, filtering capabilities, and CSV export.
*   **Automation Dashboard:** Manages automated lead collection from monitored cities, including duplicate detection and invalid lead cleaning, requiring a Google Maps API key.
*   **DentalLeadGenius Integration:** A robust sync pipeline with per-lead tracking (pending/synced/failed), auto-sync, manual bulk sync, and diagnostics. Requires `DLG_IMPORT_URL` and `DLG_IMPORT_API_KEY`. The sync pipeline includes retry mechanisms with exponential backoff and comprehensive error capturing.
*   **Next-Gen AI Enrichment Pipeline (v2):** A 6-phase intelligent pipeline for lead quality enhancement: Scheduler Broker, Website Discovery, Email Extraction, AI Email Classification (LLM-style scoring), Global Lead Scoring (0-100 score with A/B/C tier), and Advanced Duplicate Detection (fuzzy matching). It includes services for Email Classification, Fraud Detection, Website Discovery, Phone Formatting, and Lead Scoring.
*   **Multi-Tenant Architecture:** Supports organization accounts, subscription plans, and settings, with role-based access control (Owner, Admin, Staff, Readonly) and per-plan feature limits.
*   **Lead Rules Engine:** Configurable rules with conditions (e.g., equals, contains, greaterThan) and actions (e.g., setField, addTag, skipSync), allowing for automated lead processing and quality control. Includes default rules for high score priority, fraud detection, and email verification.
*   **Fraud Alert System:** Detects and categorizes alerts (high_risk, suspicious_pattern, duplicate) with severity levels (low, medium, high, critical) and a resolution workflow.
*   **Analytics Dashboard:** Provides real-time metrics on lead collection, conversion, quality distribution, and enrichment pipeline status.
*   **Lead Scraper Agent:** Autonomous lead collection system that processes cities every 30 minutes, targeting 2,000 leads daily from 100+ cities in the USA and Canada, with automatic de-duplication and export capabilities.
*   **Autonomous Schedulers:** Three main schedulers: Genius Email Engine (10-min cycle), USA Lead Radar (10-min cycle for email extraction/enrichment), and Lead Scraper Agent (30-min cycle for lead collection).
*   **Phase-2 Lead Scoring:** Multi-factor scoring based on website quality, years in business, review metrics, wealth score, and clinic type prioritization, leading to A/B/C tier classification.
*   **Lead Temperature Detection:** Classifies leads as Hot, Warm, Cold, or Dead based on engagement signals (opens, clicks, replies, bookings) to prioritize follow-up.
*   **Smart Throttling:** Dynamically adjusts email sending velocity based on a reputation score, with auto-pause functionality for high bounce/complaint rates and gradual recovery.
*   **Daily Performance Reporting:** Provides metrics for lead collection (HELPER Agent) and outbound sales emails (GENIUS Agent), including conversion funnel statistics.

### System Design Choices
*   **UI/UX:** Modern, clean interface with professional loading indicators, improved accessibility, and a mobile-first approach.
*   **Data Storage:** File-based JSON with a clear migration path to PostgreSQL.
*   **API Design:** RESTful endpoints for all core functionalities, including dedicated endpoints for admin, rules engine, fraud alerts, and lead scraper agent.
*   **Error Handling & Diagnostics:** Robust error messaging, toast notifications, per-lead sync error tracking, and diagnostic endpoints.
*   **Configuration Validation:** Ensures all required environment variables are set at startup.

## External Dependencies

*   **UI Component Libraries:** `@radix-ui/*`, `shadcn/ui`, `lucide-react`, `class-variance-authority`, `tailwind-merge`, `clsx`.
*   **Data Fetching & Forms:** `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `drizzle-zod`.
*   **Date & Time:** `date-fns`.
*   **Third-Party Integrations:**
    *   **Google Maps Places API:** For lead import and automation.
    *   **DentalLeadGenius:** For automatic lead synchronization.
    *   **OpenAI:** For AI-powered conversation agents (demo booking, sales closing).
    *   **Google Calendar:** For demo booking and scheduling via OAuth2.
    *   **Stripe:** For payment processing, subscriptions, and webhooks.
*   **Database:** `@neondatabase/serverless`, `drizzle-orm` - PostgreSQL for AI agent data (conversations, bookings, payments, onboarding).

## AI Sales Automation API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/ai-agents/stats` | GET | Get AI agent statistics (conversations, bookings, pipeline, payments) |
| `/api/ai-agents/demo-booking/start` | POST | Start a demo booking conversation |
| `/api/ai-agents/demo-booking/message` | POST | Process a message in demo conversation |
| `/api/ai-agents/demo-booking/book` | POST | Book a demo slot |
| `/api/ai-agents/sales/start` | POST | Start a sales conversation |
| `/api/ai-agents/sales/message` | POST | Process a message in sales conversation |
| `/api/ai-agents/payment/create-link` | POST | Create a Stripe payment link |
| `/api/webhooks/stripe` | POST | Handle Stripe webhook events |
| `/api/ai-agents/demos/upcoming` | GET | Get upcoming demo bookings |
| `/api/ai-agents/sales/pipeline` | GET | Get sales pipeline data |
| `/api/ai-agents/payments/pending` | GET | Get pending payments |
| `/api/ai-agents/scheduler/start` | POST | Start the AI agent reminder scheduler |

## Stripe Payment Integration

### Pricing Plans (4 Plans x 2 Billing Types = 8 Price Options)

| Plan | Monthly Price | Lifetime Price | Description |
|------|---------------|----------------|-------------|
| Starter | $297/month | $997 one-time | AI Receptionist 24/7, Up to 100 calls/month |
| Pro | $497/month | $1,497 one-time | AI Receptionist, Unlimited calls, Basic analytics |
| Elite | $797/month | $2,497 one-time | Full AI suite, Priority support, Custom training |
| Elite Premium | $1,497/month | $4,997 one-time | Enterprise features, Dedicated account manager |

### Stripe API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/stripe/status` | GET | Get Stripe connection status and product configuration |
| `/api/stripe/initialize-products` | POST | Initialize/sync all products and prices in Stripe |
| `/api/stripe/plans` | GET | Get all available plans with pricing details |
| `/api/stripe/checkout` | POST | Create a checkout session for a plan |
| `/api/stripe/payment-link` | POST | Create a reusable payment link for a plan |

### Stripe Configuration
- **Replit Connector**: Uses Replit's native Stripe connector for secure key management
- **Mode Detection**: Automatically switches between TEST and LIVE modes based on available keys
- **Product Sync**: Products and prices are created/synced on initialization
- **Webhook**: `/api/webhooks/stripe` handles payment success, subscription events

### Switching to LIVE Mode
To enable real payments, the Stripe connector must have LIVE keys configured:
1. In Replit, go to Tools > Secrets (or Stripe Connector settings)
2. Add your Stripe LIVE secret key (sk_live_...)
3. Call `/api/stripe/initialize-products` to create products in LIVE mode
4. Configure webhook endpoint in Stripe Dashboard: `https://your-domain.replit.app/api/webhooks/stripe`