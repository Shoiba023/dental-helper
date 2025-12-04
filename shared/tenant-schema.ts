import { z } from "zod";

export const TenantStatus = z.enum(["active", "suspended", "cancelled", "trial"]);
export type TenantStatus = z.infer<typeof TenantStatus>;

export const UserRole = z.enum(["owner", "admin", "staff", "readonly"]);
export type UserRole = z.infer<typeof UserRole>;

export const SubscriptionPlan = z.enum(["starter", "growth", "elite", "enterprise"]);
export type SubscriptionPlan = z.infer<typeof SubscriptionPlan>;

export const tenantSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  status: TenantStatus,
  plan: SubscriptionPlan,
  
  ownerId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  
  trialEndsAt: z.string().nullable(),
  subscriptionId: z.string().nullable(),
  stripeCustomerId: z.string().nullable(),
  
  settings: z.object({
    timezone: z.string().default("America/New_York"),
    locale: z.string().default("en-US"),
    currency: z.string().default("USD"),
    
    branding: z.object({
      logoUrl: z.string().nullable(),
      primaryColor: z.string().default("#0891b2"),
      accentColor: z.string().default("#0d9488"),
      companyName: z.string().nullable(),
    }),
    
    features: z.object({
      aiReceptionist: z.boolean().default(false),
      smsEnabled: z.boolean().default(false),
      apiAccess: z.boolean().default(false),
      whiteLabel: z.boolean().default(false),
      multiLocation: z.boolean().default(false),
      customDomain: z.boolean().default(false),
    }),
    
    limits: z.object({
      maxLeads: z.number().default(1000),
      maxCalls: z.number().default(500),
      maxPhoneNumbers: z.number().default(1),
      maxUsers: z.number().default(3),
      maxLocations: z.number().default(1),
    }),
  }),
  
  metadata: z.record(z.string()).optional(),
});

export type Tenant = z.infer<typeof tenantSchema>;

export const tenantUserSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  userId: z.string(),
  role: UserRole,
  
  email: z.string().email(),
  name: z.string(),
  
  invitedAt: z.string(),
  joinedAt: z.string().nullable(),
  lastActiveAt: z.string().nullable(),
  
  permissions: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

export type TenantUser = z.infer<typeof tenantUserSchema>;

export const locationSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  
  name: z.string(),
  address: z.string(),
  city: z.string(),
  state: z.string(),
  zipCode: z.string(),
  country: z.string().default("US"),
  
  phone: z.string().nullable(),
  email: z.string().nullable(),
  timezone: z.string(),
  
  settings: z.object({
    businessHours: z.record(z.object({
      open: z.string(),
      close: z.string(),
      closed: z.boolean().default(false),
    })),
    aiEnabled: z.boolean().default(true),
    phoneNumber: z.string().nullable(),
  }),
  
  isActive: z.boolean().default(true),
  createdAt: z.string(),
});

export type Location = z.infer<typeof locationSchema>;

export const insertTenantSchema = tenantSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertTenant = z.infer<typeof insertTenantSchema>;

export const insertTenantUserSchema = tenantUserSchema.omit({
  id: true,
  invitedAt: true,
});

export type InsertTenantUser = z.infer<typeof insertTenantUserSchema>;

export const PLAN_LIMITS: Record<SubscriptionPlan, typeof tenantSchema.shape.settings.shape.limits._type> = {
  starter: {
    maxLeads: 1000,
    maxCalls: 500,
    maxPhoneNumbers: 1,
    maxUsers: 3,
    maxLocations: 1,
  },
  growth: {
    maxLeads: 5000,
    maxCalls: 2000,
    maxPhoneNumbers: 3,
    maxUsers: 10,
    maxLocations: 3,
  },
  elite: {
    maxLeads: 25000,
    maxCalls: 10000,
    maxPhoneNumbers: 10,
    maxUsers: 50,
    maxLocations: 10,
  },
  enterprise: {
    maxLeads: -1,
    maxCalls: -1,
    maxPhoneNumbers: -1,
    maxUsers: -1,
    maxLocations: -1,
  },
};

export const PLAN_FEATURES: Record<SubscriptionPlan, typeof tenantSchema.shape.settings.shape.features._type> = {
  starter: {
    aiReceptionist: true,
    smsEnabled: false,
    apiAccess: false,
    whiteLabel: false,
    multiLocation: false,
    customDomain: false,
  },
  growth: {
    aiReceptionist: true,
    smsEnabled: true,
    apiAccess: true,
    whiteLabel: false,
    multiLocation: false,
    customDomain: false,
  },
  elite: {
    aiReceptionist: true,
    smsEnabled: true,
    apiAccess: true,
    whiteLabel: true,
    multiLocation: true,
    customDomain: true,
  },
  enterprise: {
    aiReceptionist: true,
    smsEnabled: true,
    apiAccess: true,
    whiteLabel: true,
    multiLocation: true,
    customDomain: true,
  },
};

export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  owner: [
    "manage:tenant",
    "manage:billing",
    "manage:users",
    "manage:locations",
    "manage:settings",
    "view:analytics",
    "manage:leads",
    "manage:campaigns",
    "manage:integrations",
  ],
  admin: [
    "manage:users",
    "manage:locations",
    "manage:settings",
    "view:analytics",
    "manage:leads",
    "manage:campaigns",
    "manage:integrations",
  ],
  staff: [
    "view:analytics",
    "manage:leads",
    "view:campaigns",
  ],
  readonly: [
    "view:analytics",
    "view:leads",
    "view:campaigns",
  ],
};
