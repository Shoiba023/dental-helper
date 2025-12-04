# Multi-Tenant Architecture Documentation

## Overview

DentalLeadGenius implements a multi-tenant architecture to serve multiple dental practices from a single platform while maintaining complete data isolation and customization per tenant.

## Tenant Model

### Tenant Entity
```typescript
interface Tenant {
  id: string;                    // Unique tenant identifier
  name: string;                  // Practice name
  slug: string;                  // URL-friendly identifier
  ownerId: string;               // Primary account owner
  plan: 'starter' | 'growth' | 'elite';
  status: 'active' | 'suspended' | 'canceled';
  settings: TenantSettings;
  createdAt: Date;
  updatedAt: Date;
}

interface TenantSettings {
  timezone: string;
  businessHours: BusinessHours[];
  branding: BrandingConfig;
  notifications: NotificationConfig;
  integrations: IntegrationConfig[];
}
```

### Lead Association
All leads are associated with a tenant:
```typescript
interface Lead {
  id: number;
  tenantId: string;              // Required: tenant association
  clinicAccountId?: string;      // Optional: sub-account within tenant
  // ... other fields
}
```

## Data Isolation

### Database Level
- Tenant ID is a required foreign key on all data tables
- All queries are automatically scoped by tenant
- Row-level security (RLS) policies prevent cross-tenant access

### Application Level
- Middleware extracts tenant from request
- All service methods require tenant context
- API responses only include tenant's own data

### Example Query Scoping
```typescript
// Storage method with tenant scoping
async getAllLeads(tenantId: string, filters?: LeadFilters): Promise<Lead[]> {
  return this.db
    .select()
    .from(leads)
    .where(eq(leads.tenantId, tenantId))
    .andWhere(this.buildFilters(filters));
}
```

## Tenant Provisioning

### Onboarding Flow
1. User signs up / demo booking
2. Tenant record created
3. Default settings applied
4. Phone number provisioned
5. Welcome email sent
6. Onboarding checklist initialized

### Provisioning API
```typescript
// POST /api/tenants
interface CreateTenantRequest {
  name: string;
  email: string;
  plan: 'starter' | 'growth' | 'elite';
  trialDays?: number;
}

// Response
interface CreateTenantResponse {
  tenant: Tenant;
  user: User;
  phoneNumber: string;
  dashboardUrl: string;
}
```

## Authentication & Authorization

### Tenant-Aware Auth
```typescript
interface AuthToken {
  userId: string;
  tenantId: string;
  roles: string[];
  permissions: string[];
  exp: number;
}
```

### Role-Based Access
- **Owner**: Full access, billing management
- **Admin**: Full access except billing
- **Staff**: Limited access, no settings
- **Read-Only**: View-only access

### Permission Matrix
| Resource | Owner | Admin | Staff | Read-Only |
|----------|-------|-------|-------|-----------|
| Leads | CRUD | CRUD | RU | R |
| Settings | CRUD | CRU | R | R |
| Billing | CRUD | R | - | - |
| Users | CRUD | CRU | R | R |
| Analytics | R | R | R | R |

## Multi-Location Support

### Location Model (Elite Plan)
```typescript
interface Location {
  id: string;
  tenantId: string;
  name: string;
  address: Address;
  phoneNumber: string;
  businessHours: BusinessHours[];
  staff: string[];
}
```

### Location-Based Routing
- Leads assigned to specific locations
- Calls routed by location phone number
- Location-specific analytics
- Per-location settings

## White-Label Configuration

### Branding Options
```typescript
interface BrandingConfig {
  logo: string;
  primaryColor: string;
  accentColor: string;
  customDomain?: string;
  emailFromName: string;
  emailFromAddress: string;
  smsFromName: string;
}
```

### Custom Domain Setup
1. Add CNAME record to DNS
2. SSL certificate provisioned automatically
3. Custom domain activated in settings

## API Rate Limiting

### Per-Tenant Limits
| Plan | Requests/min | Leads/month | API Calls/day |
|------|-------------|-------------|---------------|
| Starter | 60 | 1,000 | 10,000 |
| Growth | 120 | 5,000 | 50,000 |
| Elite | 300 | Unlimited | Unlimited |

### Rate Limit Headers
```
X-RateLimit-Limit: 120
X-RateLimit-Remaining: 118
X-RateLimit-Reset: 1638360000
```

## Tenant Lifecycle

### States
1. **Trial**: 14-day free trial
2. **Active**: Paid subscription
3. **Past Due**: Failed payment (7-day grace)
4. **Suspended**: Access restricted
5. **Canceled**: Data retained 30 days
6. **Deleted**: Data permanently removed

### State Transitions
```
Trial → Active (payment added)
Trial → Canceled (no conversion)
Active → Past Due (payment failed)
Past Due → Active (payment succeeds)
Past Due → Suspended (after 7 days)
Suspended → Active (payment succeeds)
Suspended → Canceled (after 30 days)
Canceled → Deleted (after 30 days)
```

## Data Export & Portability

### Export Formats
- CSV: Leads, contacts, appointments
- JSON: Full data export
- PDF: Analytics reports

### Export API
```typescript
// POST /api/tenants/:id/export
interface ExportRequest {
  format: 'csv' | 'json' | 'pdf';
  resources: ('leads' | 'contacts' | 'appointments' | 'analytics')[];
  dateRange?: DateRange;
}
```

## Monitoring & Observability

### Per-Tenant Metrics
- Active users
- Lead count
- API usage
- Error rates
- Feature adoption

### Admin Dashboard
- Cross-tenant overview
- Revenue metrics
- Churn indicators
- Support tickets
