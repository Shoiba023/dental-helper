# Dental Maps Lead Helper

## Overview

Dental Maps Lead Helper is a productivity tool designed to help users collect and organize dental clinic leads from Google Maps. The application provides a clean, efficient interface for manually entering lead information and viewing collected data in a structured table format. Built as a full-stack web application, it features a React frontend with shadcn/ui components and an Express backend with file-based JSON storage.

## Recent Changes (Dec 2024)
- **Final Polish Upgrade:**
  - Smooth button press animations (scale transform on click)
  - Fade-in animations for cards and tables
  - Modern error message styling with AlertCircle icons and red borders
  - Professional loading spinner component for async operations
  - Pagination support for large lead lists (25 per page with smart page controls)
  - Improved toast notifications with shadow and rounded styling
  - Accessibility improvements (aria-invalid on required inputs)
- **Mobile Optimization:**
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
- `GET /api/config` - Returns configuration (Google API key availability)
- `GET /api/leads` - Retrieves all leads with optional city/search filtering
- `POST /api/leads` - Creates a new lead with Zod schema validation
- `POST /api/import/google-places` - Imports leads from Google Places API (requires GOOGLE_MAPS_API_KEY)
- `GET /api/leads/export.csv` - Exports all leads as a CSV file download

**Data Storage:**
- File-based JSON storage in `data/leads.json` directory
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

**Session Management (Configured but Unused):**
- express-session with connect-pg-simple store (PostgreSQL session storage)
- Authentication infrastructure present but not actively implemented in current routes