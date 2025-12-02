import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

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
  // Sync tracking fields
  syncStatus: text("sync_status").notNull().default("pending"),
  syncedAt: timestamp("synced_at"),
  syncError: text("sync_error"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertLeadSchema = createInsertSchema(leads).omit({
  id: true,
  createdAt: true,
  syncedAt: true,
}).extend({
  clinicName: z.string().min(1, "Clinic name is required"),
  contactPerson: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  website: z.string().url().optional().nullable().or(z.literal("")),
  address: z.string().optional().nullable(),
  city: z.string().min(1, "City is required"),
  state: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  googleMapsUrl: z.string().min(1, "Google Maps URL is required"),
  rating: z.number().min(0).max(5).optional().nullable(),
  notes: z.string().optional().nullable(),
  source: z.string().optional().default("Google Maps"),
  status: z.enum(leadStatuses).default("new"),
  syncStatus: z.enum(syncStatuses).optional().default("pending"),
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
  country: text("country"),
  searchQuery: text("search_query").notNull().default("dental clinic"),
  isActive: text("is_active").notNull().default("true"),
  lastRunAt: timestamp("last_run_at"),
  nextRunAt: timestamp("next_run_at"),
  leadsFound: integer("leads_found").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertMonitoredCitySchema = createInsertSchema(monitoredCities).omit({
  id: true,
  createdAt: true,
  lastRunAt: true,
  nextRunAt: true,
  leadsFound: true,
}).extend({
  cityName: z.string().min(1, "City name is required"),
  country: z.string().optional().nullable(),
  searchQuery: z.string().default("dental clinic"),
  isActive: z.string().default("true"),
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
