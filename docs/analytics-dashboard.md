# Analytics Dashboard Documentation

## Overview

The Analytics Dashboard provides real-time insights into lead collection, enrichment, and conversion performance. It's designed to give dental practices and administrators complete visibility into the lead pipeline.

## Features

### Summary Metrics
- **Total Leads**: Count of all leads in the system
- **Verified Emails**: Leads with AI-verified email addresses
- **Average Lead Score**: Mean AI-generated quality score (0-100)
- **Sync Rate**: Percentage of leads synced to DentalLeadGenius

### Lead Quality Distribution
Leads are classified into three tiers using AI scoring:
- **Tier A (70+)**: High intent, ready to convert
- **Tier B (40-69)**: Medium intent, needs nurturing
- **Tier C (<40)**: Low intent, requires qualification

### Fraud Detection
Real-time fraud risk assessment:
- **Trusted (0-19)**: Low risk, verified data
- **Low Risk (20-39)**: Minor concerns
- **Medium Risk (40-69)**: Review recommended
- **High Risk (70+)**: Suspicious patterns detected

### Conversion Funnel
Track lead progression through the pipeline:
1. Total Leads Collected
2. Has Website
3. Email Extracted
4. Email Verified
5. High Quality (A/B Tier)
6. Synced to DentalLeadGenius

### Geographic Distribution
Top cities by lead count with:
- Lead count per city
- Verified email count
- Average lead score

### Enrichment Pipeline Status
Monitor AI enrichment progress:
- Complete: Fully enriched leads
- In Progress: Currently being enriched
- Pending: Awaiting enrichment
- Average enrichment time

## API Endpoints

### GET /api/analytics/summary
Returns comprehensive analytics summary.

**Response:**
```json
{
  "timestamp": "2024-12-04T10:00:00Z",
  "leads": {
    "total": 1500,
    "withEmail": 1200,
    "withPhone": 1100,
    "withWebsite": 900,
    "verifiedEmails": 800,
    "duplicatesRemoved": 50
  },
  "quality": {
    "tierA": 300,
    "tierB": 600,
    "tierC": 600,
    "avgLeadScore": 55,
    "avgEmailConfidence": 72
  },
  "sync": {
    "synced": 1200,
    "pending": 250,
    "failed": 50,
    "syncRate": 80
  },
  "fraud": {
    "highRisk": 20,
    "mediumRisk": 80,
    "lowRisk": 200,
    "trusted": 1200
  },
  "enrichment": {
    "complete": 1300,
    "inProgress": 100,
    "pending": 100,
    "avgEnrichmentTime": 2500
  },
  "cities": [
    {"name": "Calgary", "leadCount": 500, "verifiedEmails": 400, "avgScore": 65}
  ]
}
```

### GET /api/analytics/timeseries
Returns time-series data for charting.

**Query Parameters:**
- `period`: "daily" | "weekly" | "monthly"
- `days`: Number of days to include (default: 30)

### GET /api/analytics/funnel
Returns conversion funnel stages with dropoff rates.

### GET /api/analytics/cities
Returns geographic distribution of leads.

## Frontend Components

### Dashboard Page (`client/src/pages/dashboard.tsx`)
Main dashboard with responsive grid layout:
- StatCard: Displays key metrics with icons
- TierBadge: Shows lead tier distribution
- FunnelStep: Visualizes conversion funnel
- CityRow: Lists top cities

### Data Fetching
Uses TanStack Query with:
- 30-second auto-refresh interval
- Loading states
- Error handling with retry

## Usage

Navigate to `/dashboard` to view the analytics dashboard. Data refreshes automatically every 30 seconds, or click "Refresh" for immediate update.

## Performance Considerations

- Analytics are calculated on-demand from stored leads
- Large datasets may benefit from caching
- Consider implementing server-side aggregation for 10k+ leads
