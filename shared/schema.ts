import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, real, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Lead quality tiers based on scoring
export const qualityTiers = ["high", "medium", "low"] as const;
export type QualityTier = typeof qualityTiers[number];

// AI Lead Tiers (A/B/C classification)
export const aiLeadTiers = ["A", "B", "C"] as const;
export type AILeadTier = typeof aiLeadTiers[number];

// AI Email Types (department classification)
export const aiEmailTypes = ["front_desk", "info", "billing", "marketing", "dentist", "other", "unknown"] as const;
export type AIEmailType = typeof aiEmailTypes[number];

// Website Discovery Status
export const websiteDiscoveryStatuses = ["pending", "discovered", "failed", "not_needed"] as const;
export type WebsiteDiscoveryStatus = typeof websiteDiscoveryStatuses[number];

// Enrichment Phases
export const enrichmentPhases = ["pending", "discovery", "extraction", "verification", "scoring", "dedup", "sync", "complete"] as const;
export type EnrichmentPhase = typeof enrichmentPhases[number];

// Supported Countries
export const supportedCountries = ["US", "CA", "UK", "AU"] as const;
export type SupportedCountry = typeof supportedCountries[number];

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Lead statuses for tracking contact progress
export const leadStatuses = ["new", "contacted", "qualified", "not_interested"] as const;
export type LeadStatus = typeof leadStatuses[number];

// Sync statuses for tracking DentalLeadGenius sync state
export const syncStatuses = ["pending", "synced", "failed"] as const;
export type SyncStatus = typeof syncStatuses[number];

// Lead sources for tracking origin
export const leadSources = ["manual", "google-places", "Auto-Collection", "Google Maps", "Google Places API"] as const;
export type LeadSource = typeof leadSources[number];

export const leads = pgTable("leads", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  clinicName: text("clinic_name").notNull(),
  contactPerson: text("contact_person"),
  phone: text("phone"),
  email: text("email"),
  website: text("website"),
  address: text("address"),
  city: text("city").notNull(),
  state: text("state"), // State/Province
  country: text("country"),
  googleMapsUrl: text("google_maps_url").notNull(),
  rating: real("rating"),
  notes: text("notes"),
  source: text("source").notNull().default("Google Maps"),
  status: text("status").notNull().default("new"),
  marketingOptIn: text("marketing_opt_in").notNull().default("true"),
  
  // Multi-country support fields
  countryCode: text("country_code"), // US, CA, UK, AU
  phoneFormatted: text("phone_formatted"), // E.164 format
  
  // AI Email Verification fields (basic)
  emailVerified: text("email_verified").default("false"),
  emailConfidence: integer("email_confidence").default(0),
  emailVerificationReason: text("email_verification_reason"),
  
  // Advanced AI Email Classification fields
  aiEmailAuthScore: integer("ai_email_auth_score").default(0), // 0-100 authenticity
  aiEmailDeliverabilityScore: integer("ai_email_deliverability_score").default(0), // 0-100 deliverability
  aiEmailType: text("ai_email_type").default("unknown"), // front_desk, info, billing, etc.
  aiEmailConfidence: integer("ai_email_confidence").default(0), // 0-100 classification confidence
  aiEmailFraudRisk: integer("ai_email_fraud_risk").default(0), // 0-100 email fraud risk
  aiEmailDomain: text("ai_email_domain"), // Extracted domain from email
  aiEmailPersonal: text("ai_email_personal").default("false"), // "true" if personal email
  aiEmailDisposable: text("ai_email_disposable").default("false"), // "true" if disposable
  aiEmailCatchAll: text("ai_email_catch_all").default("false"), // "true" if catch-all domain
  
  // AI Lead Scoring fields
  score: integer("score").default(0),
  quality: text("quality").default("low"),
  aiLeadScore: integer("ai_lead_score").default(0), // 0-100 AI Intent Score
  aiLeadTier: text("ai_lead_tier").default("C"), // A, B, C
  aiLeadNotes: text("ai_lead_notes"), // AI-generated insights
  
  // Duplicate Detection fields (enhanced)
  isDuplicate: text("is_duplicate").default("false"),
  duplicateOf: integer("duplicate_of"),
  duplicateClusterId: text("duplicate_cluster_id"), // Cluster for related duplicates
  duplicateRootLeadId: integer("duplicate_root_lead_id"), // Primary lead in cluster
  duplicateConfidence: integer("duplicate_confidence").default(0), // 0-100 confidence score
  duplicateMergedFrom: text("duplicate_merged_from"), // JSON array of merged lead IDs
  
  // Website Discovery fields (enhanced)
  websiteConfidence: integer("website_confidence").default(0),
  websiteDiscoveredUrl: text("website_discovered_url"),
  websiteDiscoveryStatus: text("website_discovery_status").default("pending"), // pending, discovered, failed, not_needed
  lastWebsiteDiscoveryAt: timestamp("last_website_discovery_at"),
  contactPageUrl: text("contact_page_url"), // Discovered contact page
  staffPageUrl: text("staff_page_url"), // Discovered staff page
  whatsappLink: text("whatsapp_link"), // Discovered WhatsApp
  hasBookingSystem: text("has_booking_system").default("false"), // "true" | "false"
  officeHours: text("office_hours"), // Extracted office hours
  
  // Fraud Detection fields
  aiFraudRiskScore: integer("ai_fraud_risk_score").default(0), // 0-100 risk
  fraudReasons: text("fraud_reasons"), // JSON array of reasons
  
  // Enrichment Pipeline fields
  enrichmentPhase: text("enrichment_phase").default("pending"), // Current phase
  enrichmentStatus: text("enrichment_status").default("pending"), // Overall status
  enrichmentScore: integer("enrichment_score").default(0), // 0-100 enrichment completeness
  enrichmentLastRun: timestamp("enrichment_last_run"), // Last enrichment run time
  lastEnrichedAt: timestamp("last_enriched_at"),
  lastEnrichmentDuration: integer("last_enrichment_duration"), // Milliseconds
  
  // Lead Tier and Campaign fields
  tier: text("tier"), // A, B, C lead tier for campaigns
  tags: text("tags"), // JSON array of tags for categorization
  
  // Fraud Alert fields
  fraudAlertType: text("fraud_alert_type"), // Type of fraud alert
  fraudAlertSeverity: text("fraud_alert_severity"), // low, medium, high, critical
  
  // Retry Tracking fields
  emailRetryCount: integer("email_retry_count").default(0),
  websiteRetryCount: integer("website_retry_count").default(0),
  syncRetryCount: integer("sync_retry_count").default(0),
  lastEmailRetryAt: timestamp("last_email_retry_at"),
  lastWebsiteRetryAt: timestamp("last_website_retry_at"),
  
  // Email Extraction Tracking (Genius collaboration)
  hasValidEmail: text("has_valid_email").default("false"), // "true" if email is validated
  lastEmailExtractionTime: timestamp("last_email_extraction_time"), // When email was last extracted
  emailExtractionSource: text("email_extraction_source"), // footer, contact, staff, appointment
  
  // Email Campaign Tracking (Genius Engine)
  lastEmailedAt: timestamp("last_emailed_at"), // When clinic was last emailed
  emailSequenceNumber: integer("email_sequence_number").default(0), // 0=never, 1=first, 2=followup1, 3=followup2
  emailOptOut: text("email_opt_out").default("false"), // "true" if opted out
  
  // Sync tracking fields
  syncStatus: text("sync_status").notNull().default("pending"),
  syncedAt: timestamp("synced_at"),
  syncError: text("sync_error"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Base schema with only required fields for creation
const baseLeadSchema = z.object({
  clinicName: z.string().min(1, "Clinic name is required"),
  city: z.string().min(1, "City is required"),
  googleMapsUrl: z.string().min(1, "Google Maps URL is required"),
});

// Full insert schema with all optional AI enrichment fields
export const insertLeadSchema = baseLeadSchema.extend({
  contactPerson: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  website: z.string().url().optional().nullable().or(z.literal("")),
  address: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  rating: z.number().min(0).max(5).optional().nullable(),
  notes: z.string().optional().nullable(),
  source: z.string().optional(),
  status: z.enum(leadStatuses).optional(),
  marketingOptIn: z.string().optional(),
  
  // Multi-country support (optional)
  countryCode: z.string().optional().nullable(),
  phoneFormatted: z.string().optional().nullable(),
  
  // Basic AI Email Verification (optional - populated by enrichment)
  emailVerified: z.string().optional(),
  emailConfidence: z.number().min(0).max(100).optional(),
  emailVerificationReason: z.string().optional().nullable(),
  
  // Advanced AI Email Classification (optional - populated by enrichment)
  aiEmailAuthScore: z.number().min(0).max(100).optional(),
  aiEmailDeliverabilityScore: z.number().min(0).max(100).optional(),
  aiEmailType: z.enum(aiEmailTypes).optional(),
  aiEmailConfidence: z.number().min(0).max(100).optional(),
  aiEmailFraudRisk: z.number().min(0).max(100).optional(),
  aiEmailDomain: z.string().optional().nullable(),
  aiEmailPersonal: z.string().optional(),
  aiEmailDisposable: z.string().optional(),
  aiEmailCatchAll: z.string().optional(),
  
  // AI Lead Scoring (optional - populated by enrichment)
  score: z.number().min(0).max(100).optional(),
  quality: z.enum(qualityTiers).optional(),
  aiLeadScore: z.number().min(0).max(100).optional(),
  aiLeadTier: z.enum(aiLeadTiers).optional(),
  aiLeadNotes: z.string().optional().nullable(),
  
  // Duplicate Detection (optional)
  isDuplicate: z.string().optional(),
  duplicateOf: z.number().optional().nullable(),
  duplicateClusterId: z.string().optional().nullable(),
  duplicateRootLeadId: z.number().optional().nullable(),
  duplicateConfidence: z.number().min(0).max(100).optional(),
  duplicateMergedFrom: z.string().optional().nullable(),
  
  // Website Discovery (optional - populated by enrichment)
  websiteConfidence: z.number().min(0).max(100).optional(),
  websiteDiscoveredUrl: z.string().optional().nullable(),
  websiteDiscoveryStatus: z.enum(websiteDiscoveryStatuses).optional(),
  lastWebsiteDiscoveryAt: z.date().optional().nullable(),
  contactPageUrl: z.string().optional().nullable(),
  staffPageUrl: z.string().optional().nullable(),
  whatsappLink: z.string().optional().nullable(),
  hasBookingSystem: z.string().optional(),
  officeHours: z.string().optional().nullable(),
  
  // Fraud Detection (optional - populated by enrichment)
  aiFraudRiskScore: z.number().min(0).max(100).optional(),
  fraudReasons: z.string().optional().nullable(),
  
  // Enrichment Pipeline (optional)
  enrichmentPhase: z.enum(enrichmentPhases).optional(),
  enrichmentStatus: z.string().optional(),
  enrichmentScore: z.number().min(0).max(100).optional(),
  enrichmentLastRun: z.date().optional().nullable(),
  lastEnrichedAt: z.date().optional().nullable(),
  lastEnrichmentDuration: z.number().optional().nullable(),
  
  // Lead Tier and Campaign fields (optional)
  tier: z.string().optional().nullable(),
  tags: z.string().optional().nullable(),
  
  // Fraud Alert fields (optional)
  fraudAlertType: z.string().optional().nullable(),
  fraudAlertSeverity: z.string().optional().nullable(),
  
  // Retry Tracking (optional)
  emailRetryCount: z.number().optional(),
  websiteRetryCount: z.number().optional(),
  syncRetryCount: z.number().optional(),
  lastEmailRetryAt: z.date().optional().nullable(),
  lastWebsiteRetryAt: z.date().optional().nullable(),
  
  // Email Extraction Tracking (Genius collaboration)
  hasValidEmail: z.string().optional(),
  lastEmailExtractionTime: z.date().optional().nullable(),
  emailExtractionSource: z.string().optional().nullable(),
  
  // Email Campaign Tracking (Genius Engine)
  lastEmailedAt: z.date().optional().nullable(),
  emailSequenceNumber: z.number().optional(),
  emailOptOut: z.string().optional(),
  
  // Sync fields (optional)
  syncStatus: z.enum(syncStatuses).optional(),
  syncError: z.string().optional().nullable(),
});

export const updateLeadSchema = insertLeadSchema.partial().extend({
  id: z.number(),
});

export type InsertLead = z.infer<typeof insertLeadSchema>;
export type UpdateLead = z.infer<typeof updateLeadSchema>;
export type Lead = typeof leads.$inferSelect;

export const monitoredCities = pgTable("monitored_cities", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  cityName: text("city_name").notNull(),
  state: text("state"), // State abbreviation (FL, CA, TX, etc.)
  country: text("country"),
  searchQuery: text("search_query").notNull().default("dental clinic"),
  isActive: text("is_active").notNull().default("true"),
  priority: text("priority").notNull().default("false"), // Priority cities get processed first
  lastRunAt: timestamp("last_run_at"),
  nextRunAt: timestamp("next_run_at"),
  leadsFound: integer("leads_found").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertMonitoredCitySchema = z.object({
  cityName: z.string().min(1, "City name is required"),
  state: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  searchQuery: z.string().default("dental clinic"),
  isActive: z.string().default("true"),
  priority: z.string().default("false"),
});

export type InsertMonitoredCity = z.infer<typeof insertMonitoredCitySchema>;
export type MonitoredCity = typeof monitoredCities.$inferSelect;

export const automationSettings = pgTable("automation_settings", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  autoRefreshEnabled: text("auto_refresh_enabled").notNull().default("true"),
  refreshIntervalHours: integer("refresh_interval_hours").notNull().default(24),
  lastGlobalRunAt: timestamp("last_global_run_at"),
  nextGlobalRunAt: timestamp("next_global_run_at"),
  dentalLeadGeniusEnabled: text("dental_lead_genius_enabled").notNull().default("false"),
  dentalLeadGeniusApiKey: text("dental_lead_genius_api_key"),
});

export type AutomationSettings = typeof automationSettings.$inferSelect;
