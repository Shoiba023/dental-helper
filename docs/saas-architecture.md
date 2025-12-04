# SaaS Architecture Documentation

## Overview

DentalLeadGenius is built as a modern SaaS platform designed for scalability, reliability, and multi-tenant operation. This document outlines the architecture for investor and technical stakeholders.

## System Architecture

```
                                    ┌─────────────────┐
                                    │   CloudFlare    │
                                    │   (CDN/WAF)     │
                                    └────────┬────────┘
                                             │
                              ┌──────────────┴──────────────┐
                              │                             │
                     ┌────────▼────────┐          ┌─────────▼────────┐
                     │  Landing Site   │          │   Application    │
                     │  (Static/SSR)   │          │   (React SPA)    │
                     └─────────────────┘          └─────────┬────────┘
                                                            │
                                                   ┌────────▼────────┐
                                                   │   API Gateway   │
                                                   │   (Express.js)  │
                                                   └────────┬────────┘
                                                            │
                    ┌───────────────────┬───────────────────┼───────────────────┬───────────────────┐
                    │                   │                   │                   │                   │
           ┌────────▼────────┐ ┌────────▼────────┐ ┌────────▼────────┐ ┌────────▼────────┐ ┌────────▼────────┐
           │   Auth Service  │ │  Lead Service   │ │ Enrichment Svc  │ │  Billing Svc    │ │ Analytics Svc   │
           │   (Passport)    │ │  (CRUD/Sync)    │ │ (AI Pipeline)   │ │   (Stripe)      │ │ (Metrics)       │
           └────────┬────────┘ └────────┬────────┘ └────────┬────────┘ └────────┬────────┘ └────────┬────────┘
                    │                   │                   │                   │                   │
                    └───────────────────┴───────────────────┴───────────────────┴───────────────────┘
                                                            │
                                                   ┌────────▼────────┐
                                                   │    PostgreSQL   │
                                                   │    (Neon)       │
                                                   └─────────────────┘
```

## Technology Stack

### Frontend
| Component | Technology | Purpose |
|-----------|------------|---------|
| UI Framework | React 18 | Component-based UI |
| Build Tool | Vite | Fast development & builds |
| Styling | Tailwind CSS | Utility-first styling |
| Components | shadcn/ui | Accessible component library |
| State | TanStack Query | Server state management |
| Routing | Wouter | Lightweight routing |
| Forms | React Hook Form | Form validation |

### Backend
| Component | Technology | Purpose |
|-----------|------------|---------|
| Runtime | Node.js 20 | JavaScript runtime |
| Framework | Express.js | HTTP server |
| Database | PostgreSQL (Neon) | Data persistence |
| ORM | Drizzle | Type-safe database queries |
| Validation | Zod | Schema validation |
| Auth | Passport.js | Authentication |
| Payments | Stripe | Subscription billing |

### Infrastructure
| Component | Technology | Purpose |
|-----------|------------|---------|
| Hosting | Replit | Application hosting |
| CDN | CloudFlare | Static asset delivery |
| DNS | CloudFlare | Domain management |
| SSL | Auto-provisioned | HTTPS encryption |
| Monitoring | Built-in logs | Application monitoring |

## Key Services

### 1. Lead Management Service
Core CRUD operations for dental leads with:
- Duplicate detection
- AI enrichment triggers
- Sync orchestration
- Export capabilities

### 2. AI Enrichment Pipeline
6-phase intelligent lead processing:
1. Website Discovery
2. Email Extraction
3. Email Verification
4. Lead Scoring
5. Fraud Detection
6. Sync to DLG

### 3. Analytics Service
Real-time metrics and reporting:
- Lead quality distribution
- Conversion funnel
- Geographic insights
- Enrichment performance

### 4. Billing Service
Stripe-integrated subscription management:
- Multi-tier pricing
- Free trials
- Usage-based billing
- Self-service portal

### 5. Campaign Service
Automated nurture sequences:
- 5-day onboarding
- Reactivation campaigns
- SMS/Email templates
- A/B testing

## Data Model

### Core Entities
```typescript
// Tenant (Practice)
interface Tenant {
  id: string;
  name: string;
  plan: 'starter' | 'growth' | 'elite';
  status: 'active' | 'suspended' | 'canceled';
}

// Lead
interface Lead {
  id: number;
  tenantId: string;
  clinicName: string;
  // ... 40+ enrichment fields
}

// Subscription
interface Subscription {
  id: string;
  tenantId: string;
  planId: string;
  status: 'trialing' | 'active' | 'past_due' | 'canceled';
}
```

## Scalability Design

### Horizontal Scaling
- Stateless application servers
- Database connection pooling
- CDN for static assets
- Queue-based background jobs

### Performance Optimizations
- Response caching (30-second TTL for analytics)
- Lazy loading of enrichment phases
- Batch processing for sync operations
- Optimized database indexes

### Capacity Planning
| Tier | Users | Leads | API Calls/day |
|------|-------|-------|---------------|
| MVP | 100 | 100K | 100K |
| Growth | 1,000 | 1M | 1M |
| Scale | 10,000 | 10M | 10M |

## Security Architecture

### Authentication
- Session-based auth with Passport.js
- Secure, HTTP-only cookies
- CSRF protection
- Rate limiting

### Authorization
- Role-based access control (RBAC)
- Tenant isolation
- Resource-level permissions
- Audit logging

### Data Protection
- HTTPS everywhere
- Database encryption at rest
- PII handling compliance
- HIPAA-ready architecture

### API Security
- API key authentication
- Request signing (optional)
- IP allowlisting (Enterprise)
- Webhook signature verification

## Reliability

### Uptime Target
- 99.9% availability SLA (Elite)
- 99.5% availability (Growth)
- 99% availability (Starter)

### Disaster Recovery
- Automated database backups
- Point-in-time recovery
- Multi-region failover (planned)
- Data export capabilities

### Monitoring
- Application logging
- Error tracking
- Performance metrics
- Alerting (planned)

## Integration Architecture

### External APIs
| Service | Purpose | Authentication |
|---------|---------|----------------|
| Google Places | Lead discovery | API Key |
| DentalLeadGenius | Lead sync | API Key |
| Stripe | Billing | Secret Key |
| Twilio | SMS (planned) | API Key + Secret |
| SendGrid | Email (planned) | API Key |

### Webhook Support
- Stripe events for billing
- DLG sync callbacks
- Custom webhook endpoints

## Development Workflow

### Environments
| Environment | Purpose | URL |
|-------------|---------|-----|
| Development | Local testing | localhost:5000 |
| Staging | Pre-production | staging.dentalleadgenius.com |
| Production | Live system | app.dentalleadgenius.com |

### CI/CD
- Automated testing
- Code review required
- Staging deployment
- Production rollout

## Cost Structure

### Fixed Costs
- Hosting: $X/month
- Database: $X/month
- CDN: $X/month

### Variable Costs
- API calls (Google Places, etc.)
- SMS/Email delivery
- Bandwidth

### Unit Economics
- Target CAC: <$200
- Target LTV: >$2,000
- Gross Margin: >80%

## Roadmap

### Phase 1: MVP (Complete)
- Lead management
- AI enrichment
- Analytics dashboard
- Demo booking

### Phase 2: Sales Engine (Current)
- Nurture campaigns
- SMS templates
- Billing integration
- Multi-tenant foundation

### Phase 3: Scale (Next)
- Full Stripe integration
- Advanced analytics
- Mobile app
- Enterprise features

### Phase 4: AI Voice (Future)
- Voice agent integration
- Call recording
- Real-time transcription
- Appointment booking

## Investor Metrics

### Key Performance Indicators
| Metric | Current | Target (12mo) |
|--------|---------|---------------|
| MRR | $0 | $50,000 |
| Active Tenants | 0 | 100 |
| Leads Processed | 1,148 | 100,000 |
| NPS | - | >50 |

### Growth Levers
1. Outbound sales to dental practices
2. Partner referral program
3. Content marketing
4. Industry conference presence
5. Dental association partnerships

## Conclusion

DentalLeadGenius is architected for growth from day one. The modular, multi-tenant design supports scaling from early customers to enterprise deployments while maintaining security, reliability, and developer velocity.
