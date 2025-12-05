import { type User, type InsertUser, type Lead, type InsertLead, type UpdateLead, type MonitoredCity, type InsertMonitoredCity, type AutomationSettings, type SyncStatus, type Conversation, type InsertConversation, type DemoBooking, type InsertDemoBooking, type SalesPipeline, type InsertSalesPipeline, type PaymentTracking, type InsertPaymentTracking, type ClientOnboarding, type InsertClientOnboarding, type UpsellTracking, type InsertUpsellTracking } from "@shared/schema";
import { randomUUID } from "crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

const LEADS_FILE = join(process.cwd(), "data", "leads.json");
const CITIES_FILE = join(process.cwd(), "data", "monitored_cities.json");
const SETTINGS_FILE = join(process.cwd(), "data", "automation_settings.json");
const SYNC_STATE_FILE = join(process.cwd(), "data", "sync_state.json");

// AI Agent data files
const CONVERSATIONS_FILE = join(process.cwd(), "data", "conversations.json");
const DEMO_BOOKINGS_FILE = join(process.cwd(), "data", "demo_bookings.json");
const SALES_PIPELINE_FILE = join(process.cwd(), "data", "sales_pipeline.json");
const PAYMENT_TRACKING_FILE = join(process.cwd(), "data", "payment_tracking.json");
const CLIENT_ONBOARDING_FILE = join(process.cwd(), "data", "client_onboarding.json");
const UPSELL_TRACKING_FILE = join(process.cwd(), "data", "upsell_tracking.json");

// Sync state tracking for dashboard
export interface SyncState {
  lastSyncAt: Date | null;
  lastSyncError: string | null;
  totalSyncAttempts: number;
  lastSuccessfulSyncAt: Date | null;
}

export interface SyncStats {
  totalLeads: number;
  totalSynced: number;
  totalFailed: number;
  totalPending: number;
  lastSyncAt: Date | null;
  lastSyncError: string | null;
}

// AI Enhancement stats
export interface AIEnhancementStats {
  totalLeads: number;
  leadsWithVerifiedEmail: number;
  leadsWithEmail: number;
  highQualityLeads: number;
  mediumQualityLeads: number;
  lowQualityLeads: number;
  duplicateCount: number;
  averageScore: number;
}

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getAllLeads(filters?: { city?: string; search?: string; status?: string }): Promise<Lead[]>;
  getLead(id: number): Promise<Lead | undefined>;
  createLead(lead: InsertLead): Promise<Lead>;
  updateLead(data: UpdateLead): Promise<Lead | undefined>;
  deleteLead(id: number): Promise<boolean>;
  createManyLeads(leads: InsertLead[]): Promise<Lead[]>;
  checkDuplicate(phone?: string | null, website?: string | null, googleMapsUrl?: string, clinicName?: string): Promise<Lead | undefined>;
  cleanInvalidLeads(): Promise<number>;
  
  // AI Enhancement methods - USA Lead Radar
  getLeadsForProcessing(options: {
    needsEmail?: boolean;
    needsScoring?: boolean;
    needsReExtraction?: boolean;  // 14-day re-extraction cycle
    maxRetries?: number;
    limit?: number;
    country?: string;  // Filter by country (e.g., "US" for USA leads)
  }): Promise<Lead[]>;
  getAIEnhancementStats(): Promise<AIEnhancementStats>;
  getNonDuplicateLeads(): Promise<Lead[]>;
  
  // Sync tracking methods
  getUnsyncedLeads(limit?: number): Promise<Lead[]>;
  updateLeadSyncStatus(leadId: number, status: SyncStatus, error?: string | null): Promise<Lead | undefined>;
  bulkUpdateSyncStatus(leadIds: number[], status: SyncStatus, error?: string | null): Promise<number>;
  getSyncStats(): Promise<SyncStats>;
  updateSyncState(updates: Partial<SyncState>): Promise<void>;
  
  getMonitoredCities(): Promise<MonitoredCity[]>;
  getMonitoredCity(id: number): Promise<MonitoredCity | undefined>;
  addMonitoredCity(city: InsertMonitoredCity): Promise<MonitoredCity>;
  removeMonitoredCity(id: number): Promise<boolean>;
  updateMonitoredCity(id: number, updates: Partial<MonitoredCity>): Promise<MonitoredCity | undefined>;
  
  getAutomationSettings(): Promise<AutomationSettings>;
  updateAutomationSettings(updates: Partial<AutomationSettings>): Promise<AutomationSettings>;
}

function ensureDataDir() {
  const dataDir = join(process.cwd(), "data");
  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true });
  }
}

function loadLeadsFromFile(): Lead[] {
  try {
    if (existsSync(LEADS_FILE)) {
      const data = readFileSync(LEADS_FILE, "utf-8");
      const parsed = JSON.parse(data);
      return parsed.map((lead: any) => ({
        ...lead,
        // Ensure new fields have defaults for existing data
        state: lead.state || null,
        marketingOptIn: lead.marketingOptIn || "true",
        // AI Enhancement fields with defaults for legacy data
        emailVerified: lead.emailVerified || "false",
        emailConfidence: lead.emailConfidence || 0,
        emailVerificationReason: lead.emailVerificationReason || null,
        score: lead.score || 0,
        quality: lead.quality || "low",
        isDuplicate: lead.isDuplicate || "false",
        duplicateOf: lead.duplicateOf || null,
        websiteConfidence: lead.websiteConfidence || 0,
        websiteDiscoveredUrl: lead.websiteDiscoveredUrl || null,
        emailRetryCount: lead.emailRetryCount || 0,
        websiteRetryCount: lead.websiteRetryCount || 0,
        syncRetryCount: lead.syncRetryCount || 0,
        lastEmailRetryAt: lead.lastEmailRetryAt ? new Date(lead.lastEmailRetryAt) : null,
        lastWebsiteRetryAt: lead.lastWebsiteRetryAt ? new Date(lead.lastWebsiteRetryAt) : null,
        // Sync fields
        syncStatus: lead.syncStatus || "pending",
        syncedAt: lead.syncedAt ? new Date(lead.syncedAt) : null,
        syncError: lead.syncError || null,
        createdAt: lead.createdAt ? new Date(lead.createdAt) : new Date(),
        // Email automation fields (Genius Engine)
        hasValidEmail: lead.hasValidEmail || "false",
        lastEmailExtractionTime: lead.lastEmailExtractionTime ? new Date(lead.lastEmailExtractionTime) : null,
        emailExtractionSource: lead.emailExtractionSource || null,
        lastEmailedAt: lead.lastEmailedAt ? new Date(lead.lastEmailedAt) : null,
        emailSequenceNumber: lead.emailSequenceNumber || 0,
        emailOptOut: lead.emailOptOut || "false",
        // Phone formatting and country fields
        countryCode: lead.countryCode || null,
        phoneFormatted: lead.phoneFormatted || null,
        country: lead.country || null,
        // AI Email Classification fields
        aiEmailAuthScore: lead.aiEmailAuthScore || 0,
        aiEmailDeliverabilityScore: lead.aiEmailDeliverabilityScore || 0,
        aiEmailFraudRisk: lead.aiEmailFraudRisk || 0,
        aiEmailType: lead.aiEmailType || null,
        aiEmailDomain: lead.aiEmailDomain || null,
        aiEmailPersonal: lead.aiEmailPersonal || "false",
        aiEmailDisposable: lead.aiEmailDisposable || "false",
        aiEmailCatchAll: lead.aiEmailCatchAll || "false",
        // Duplicate detection v2 fields
        duplicateClusterId: lead.duplicateClusterId || null,
        duplicateConfidence: lead.duplicateConfidence || 0,
        duplicateMergedFrom: lead.duplicateMergedFrom || null,
        // AI Enrichment fields
        enrichmentStatus: lead.enrichmentStatus || "pending",
        enrichmentPhase: lead.enrichmentPhase || null,
        enrichmentScore: lead.enrichmentScore || 0,
        enrichmentLastRun: lead.enrichmentLastRun ? new Date(lead.enrichmentLastRun) : null,
        // Lead tier and campaign fields
        tier: lead.tier || null,
        fraudAlertType: lead.fraudAlertType || null,
        fraudAlertSeverity: lead.fraudAlertSeverity || null,
        tags: lead.tags || null,
      }));
    }
  } catch (error) {
    console.error("Error loading leads from file:", error);
  }
  return [];
}

function loadSyncStateFromFile(): SyncState {
  try {
    if (existsSync(SYNC_STATE_FILE)) {
      const data = readFileSync(SYNC_STATE_FILE, "utf-8");
      const parsed = JSON.parse(data);
      return {
        lastSyncAt: parsed.lastSyncAt ? new Date(parsed.lastSyncAt) : null,
        lastSyncError: parsed.lastSyncError || null,
        totalSyncAttempts: parsed.totalSyncAttempts || 0,
        lastSuccessfulSyncAt: parsed.lastSuccessfulSyncAt ? new Date(parsed.lastSuccessfulSyncAt) : null,
      };
    }
  } catch (error) {
    console.error("Error loading sync state from file:", error);
  }
  return {
    lastSyncAt: null,
    lastSyncError: null,
    totalSyncAttempts: 0,
    lastSuccessfulSyncAt: null,
  };
}

function saveSyncStateToFile(state: SyncState) {
  try {
    ensureDataDir();
    writeFileSync(SYNC_STATE_FILE, JSON.stringify(state, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving sync state to file:", error);
  }
}

function saveLeadsToFile(leads: Lead[]) {
  try {
    ensureDataDir();
    writeFileSync(LEADS_FILE, JSON.stringify(leads, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving leads to file:", error);
  }
}

function loadCitiesFromFile(): MonitoredCity[] {
  try {
    if (existsSync(CITIES_FILE)) {
      const data = readFileSync(CITIES_FILE, "utf-8");
      const parsed = JSON.parse(data);
      return parsed.map((city: any) => ({
        ...city,
        state: city.state || null,
        priority: city.priority || "false",
        createdAt: city.createdAt ? new Date(city.createdAt) : new Date(),
        lastRunAt: city.lastRunAt ? new Date(city.lastRunAt) : null,
        nextRunAt: city.nextRunAt ? new Date(city.nextRunAt) : null,
      }));
    }
  } catch (error) {
    console.error("Error loading cities from file:", error);
  }
  return [];
}

function saveCitiesToFile(cities: MonitoredCity[]) {
  try {
    ensureDataDir();
    writeFileSync(CITIES_FILE, JSON.stringify(cities, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving cities to file:", error);
  }
}

function loadSettingsFromFile(): AutomationSettings {
  try {
    if (existsSync(SETTINGS_FILE)) {
      const data = readFileSync(SETTINGS_FILE, "utf-8");
      const parsed = JSON.parse(data);
      return {
        ...parsed,
        lastGlobalRunAt: parsed.lastGlobalRunAt ? new Date(parsed.lastGlobalRunAt) : null,
        nextGlobalRunAt: parsed.nextGlobalRunAt ? new Date(parsed.nextGlobalRunAt) : null,
      };
    }
  } catch (error) {
    console.error("Error loading settings from file:", error);
  }
  return {
    id: 1,
    autoRefreshEnabled: "true",
    refreshIntervalHours: 24,
    lastGlobalRunAt: null,
    nextGlobalRunAt: null,
    dentalLeadGeniusEnabled: "false",
    dentalLeadGeniusApiKey: null,
  };
}

function saveSettingsToFile(settings: AutomationSettings) {
  try {
    ensureDataDir();
    writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving settings to file:", error);
  }
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private leads: Lead[];
  private nextLeadId: number;
  private monitoredCities: MonitoredCity[];
  private nextCityId: number;
  private automationSettings: AutomationSettings;
  private syncState: SyncState;

  constructor() {
    this.users = new Map();
    this.leads = loadLeadsFromFile();
    this.nextLeadId = this.leads.length > 0 
      ? Math.max(...this.leads.map(l => l.id)) + 1 
      : 1;
    this.monitoredCities = loadCitiesFromFile();
    this.nextCityId = this.monitoredCities.length > 0 
      ? Math.max(...this.monitoredCities.map(c => c.id)) + 1 
      : 1;
    this.automationSettings = loadSettingsFromFile();
    this.syncState = loadSyncStateFromFile();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getAllLeads(filters?: { city?: string; search?: string; status?: string }): Promise<Lead[]> {
    let result = [...this.leads];
    
    if (filters?.city) {
      const cityLower = filters.city.toLowerCase();
      result = result.filter(lead => 
        lead.city.toLowerCase().includes(cityLower)
      );
    }
    
    if (filters?.search) {
      const searchLower = filters.search.toLowerCase();
      result = result.filter(lead => 
        lead.clinicName.toLowerCase().includes(searchLower)
      );
    }
    
    if (filters?.status) {
      result = result.filter(lead => lead.status === filters.status);
    }
    
    return result.sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    });
  }

  async getLead(id: number): Promise<Lead | undefined> {
    return this.leads.find(lead => lead.id === id);
  }

  async createLead(insertLead: InsertLead): Promise<Lead> {
    const lead: Lead = {
      id: this.nextLeadId++,
      clinicName: insertLead.clinicName,
      contactPerson: insertLead.contactPerson ?? null,
      phone: insertLead.phone ?? null,
      email: insertLead.email ?? null,
      website: insertLead.website ?? null,
      address: insertLead.address ?? null,
      city: insertLead.city,
      state: insertLead.state ?? null,
      country: insertLead.country ?? null,
      googleMapsUrl: insertLead.googleMapsUrl,
      rating: insertLead.rating ?? null,
      notes: insertLead.notes ?? null,
      source: insertLead.source ?? "Google Maps",
      status: insertLead.status ?? "new",
      marketingOptIn: insertLead.marketingOptIn ?? "true",
      // AI Enhancement fields
      emailVerified: insertLead.emailVerified ?? "false",
      emailConfidence: insertLead.emailConfidence ?? 0,
      emailVerificationReason: insertLead.emailVerificationReason ?? null,
      score: insertLead.score ?? 0,
      quality: insertLead.quality ?? "low",
      isDuplicate: insertLead.isDuplicate ?? "false",
      duplicateOf: insertLead.duplicateOf ?? null,
      websiteConfidence: insertLead.websiteConfidence ?? 0,
      websiteDiscoveredUrl: insertLead.websiteDiscoveredUrl ?? null,
      emailRetryCount: insertLead.emailRetryCount ?? 0,
      websiteRetryCount: insertLead.websiteRetryCount ?? 0,
      syncRetryCount: insertLead.syncRetryCount ?? 0,
      lastEmailRetryAt: null,
      lastWebsiteRetryAt: null,
      // Sync fields
      syncStatus: insertLead.syncStatus ?? "pending",
      syncedAt: null,
      syncError: insertLead.syncError ?? null,
      createdAt: new Date(),
      // Email automation fields (Genius Engine)
      hasValidEmail: insertLead.hasValidEmail ?? "false",
      lastEmailExtractionTime: null,
      emailExtractionSource: insertLead.emailExtractionSource ?? null,
      lastEmailedAt: null,
      emailSequenceNumber: insertLead.emailSequenceNumber ?? 0,
      emailOptOut: insertLead.emailOptOut ?? "false",
      // Phone formatting and country fields
      countryCode: insertLead.countryCode ?? null,
      phoneFormatted: insertLead.phoneFormatted ?? null,
      // AI Email Classification fields
      aiEmailAuthScore: insertLead.aiEmailAuthScore ?? 0,
      aiEmailDeliverabilityScore: insertLead.aiEmailDeliverabilityScore ?? 0,
      aiEmailFraudRisk: insertLead.aiEmailFraudRisk ?? 0,
      aiEmailType: insertLead.aiEmailType ?? null,
      aiEmailDomain: insertLead.aiEmailDomain ?? null,
      aiEmailPersonal: insertLead.aiEmailPersonal ?? "false",
      aiEmailDisposable: insertLead.aiEmailDisposable ?? "false",
      aiEmailCatchAll: insertLead.aiEmailCatchAll ?? "false",
      // Duplicate detection v2 fields
      duplicateClusterId: insertLead.duplicateClusterId ?? null,
      duplicateConfidence: insertLead.duplicateConfidence ?? 0,
      duplicateMergedFrom: insertLead.duplicateMergedFrom ?? null,
      // AI Enrichment fields
      enrichmentStatus: insertLead.enrichmentStatus ?? "pending",
      enrichmentPhase: insertLead.enrichmentPhase ?? null,
      enrichmentScore: insertLead.enrichmentScore ?? 0,
      enrichmentLastRun: null,
      // Lead tier and campaign fields
      tier: insertLead.tier ?? null,
      fraudAlertType: insertLead.fraudAlertType ?? null,
      fraudAlertSeverity: insertLead.fraudAlertSeverity ?? null,
      tags: insertLead.tags ?? null,
    };
    
    this.leads.push(lead);
    saveLeadsToFile(this.leads);
    return lead;
  }

  async updateLead(data: UpdateLead): Promise<Lead | undefined> {
    const index = this.leads.findIndex(lead => lead.id === data.id);
    if (index === -1) return undefined;

    const existingLead = this.leads[index];
    const updatedLead: Lead = {
      ...existingLead,
      clinicName: data.clinicName ?? existingLead.clinicName,
      contactPerson: data.contactPerson !== undefined ? data.contactPerson : existingLead.contactPerson,
      phone: data.phone !== undefined ? data.phone : existingLead.phone,
      email: data.email !== undefined ? data.email : existingLead.email,
      website: data.website !== undefined ? data.website : existingLead.website,
      address: data.address !== undefined ? data.address : existingLead.address,
      city: data.city ?? existingLead.city,
      state: data.state !== undefined ? data.state : existingLead.state,
      country: data.country !== undefined ? data.country : existingLead.country,
      googleMapsUrl: data.googleMapsUrl ?? existingLead.googleMapsUrl,
      rating: data.rating !== undefined ? data.rating : existingLead.rating,
      notes: data.notes !== undefined ? data.notes : existingLead.notes,
      source: data.source ?? existingLead.source,
      status: data.status ?? existingLead.status,
      // AI Enhancement fields
      emailVerified: data.emailVerified !== undefined ? data.emailVerified : existingLead.emailVerified,
      emailConfidence: data.emailConfidence !== undefined ? data.emailConfidence : existingLead.emailConfidence,
      emailVerificationReason: data.emailVerificationReason !== undefined ? data.emailVerificationReason : existingLead.emailVerificationReason,
      score: data.score !== undefined ? data.score : existingLead.score,
      quality: data.quality !== undefined ? data.quality : existingLead.quality,
      isDuplicate: data.isDuplicate !== undefined ? data.isDuplicate : existingLead.isDuplicate,
      duplicateOf: data.duplicateOf !== undefined ? data.duplicateOf : existingLead.duplicateOf,
      websiteConfidence: data.websiteConfidence !== undefined ? data.websiteConfidence : existingLead.websiteConfidence,
      websiteDiscoveredUrl: data.websiteDiscoveredUrl !== undefined ? data.websiteDiscoveredUrl : existingLead.websiteDiscoveredUrl,
      emailRetryCount: data.emailRetryCount !== undefined ? data.emailRetryCount : existingLead.emailRetryCount,
      websiteRetryCount: data.websiteRetryCount !== undefined ? data.websiteRetryCount : existingLead.websiteRetryCount,
      syncRetryCount: data.syncRetryCount !== undefined ? data.syncRetryCount : existingLead.syncRetryCount,
      // Sync fields
      syncStatus: data.syncStatus !== undefined ? data.syncStatus : existingLead.syncStatus,
      syncError: data.syncError !== undefined ? data.syncError : existingLead.syncError,
      // Email Extraction Tracking (Genius Engine)
      hasValidEmail: data.hasValidEmail !== undefined ? data.hasValidEmail : existingLead.hasValidEmail,
      lastEmailExtractionTime: data.lastEmailExtractionTime !== undefined ? data.lastEmailExtractionTime : existingLead.lastEmailExtractionTime,
      emailExtractionSource: data.emailExtractionSource !== undefined ? data.emailExtractionSource : existingLead.emailExtractionSource,
      // Email Campaign Tracking (Genius Engine)
      lastEmailedAt: data.lastEmailedAt !== undefined ? data.lastEmailedAt : existingLead.lastEmailedAt,
      emailSequenceNumber: data.emailSequenceNumber !== undefined ? data.emailSequenceNumber : existingLead.emailSequenceNumber,
      emailOptOut: data.emailOptOut !== undefined ? data.emailOptOut : existingLead.emailOptOut,
      // Phone formatting and country fields
      countryCode: data.countryCode !== undefined ? data.countryCode : existingLead.countryCode,
      phoneFormatted: data.phoneFormatted !== undefined ? data.phoneFormatted : existingLead.phoneFormatted,
      // AI Email Classification fields
      aiEmailAuthScore: data.aiEmailAuthScore !== undefined ? data.aiEmailAuthScore : existingLead.aiEmailAuthScore,
      aiEmailDeliverabilityScore: data.aiEmailDeliverabilityScore !== undefined ? data.aiEmailDeliverabilityScore : existingLead.aiEmailDeliverabilityScore,
      aiEmailFraudRisk: data.aiEmailFraudRisk !== undefined ? data.aiEmailFraudRisk : existingLead.aiEmailFraudRisk,
      aiEmailType: data.aiEmailType !== undefined ? data.aiEmailType : existingLead.aiEmailType,
      aiEmailDomain: data.aiEmailDomain !== undefined ? data.aiEmailDomain : existingLead.aiEmailDomain,
      aiEmailConfidence: data.aiEmailConfidence !== undefined ? data.aiEmailConfidence : existingLead.aiEmailConfidence,
      aiEmailPersonal: data.aiEmailPersonal !== undefined ? data.aiEmailPersonal : existingLead.aiEmailPersonal,
      aiEmailDisposable: data.aiEmailDisposable !== undefined ? data.aiEmailDisposable : existingLead.aiEmailDisposable,
      aiEmailCatchAll: data.aiEmailCatchAll !== undefined ? data.aiEmailCatchAll : existingLead.aiEmailCatchAll,
      // AI Lead Scoring fields
      aiLeadScore: data.aiLeadScore !== undefined ? data.aiLeadScore : existingLead.aiLeadScore,
      aiLeadTier: data.aiLeadTier !== undefined ? data.aiLeadTier : existingLead.aiLeadTier,
      aiLeadNotes: data.aiLeadNotes !== undefined ? data.aiLeadNotes : existingLead.aiLeadNotes,
      // Duplicate detection v2 fields
      duplicateClusterId: data.duplicateClusterId !== undefined ? data.duplicateClusterId : existingLead.duplicateClusterId,
      duplicateConfidence: data.duplicateConfidence !== undefined ? data.duplicateConfidence : existingLead.duplicateConfidence,
      duplicateMergedFrom: data.duplicateMergedFrom !== undefined ? data.duplicateMergedFrom : existingLead.duplicateMergedFrom,
      // AI Enrichment fields
      enrichmentStatus: data.enrichmentStatus !== undefined ? data.enrichmentStatus : existingLead.enrichmentStatus,
      enrichmentPhase: data.enrichmentPhase !== undefined ? data.enrichmentPhase : existingLead.enrichmentPhase,
      enrichmentScore: data.enrichmentScore !== undefined ? data.enrichmentScore : existingLead.enrichmentScore,
      enrichmentLastRun: data.enrichmentLastRun !== undefined ? data.enrichmentLastRun : existingLead.enrichmentLastRun,
      // Lead tier and campaign fields
      tier: data.tier !== undefined ? data.tier : existingLead.tier,
      fraudAlertType: data.fraudAlertType !== undefined ? data.fraudAlertType : existingLead.fraudAlertType,
      fraudAlertSeverity: data.fraudAlertSeverity !== undefined ? data.fraudAlertSeverity : existingLead.fraudAlertSeverity,
      tags: data.tags !== undefined ? data.tags : existingLead.tags,
    };

    this.leads[index] = updatedLead;
    saveLeadsToFile(this.leads);
    return updatedLead;
  }

  async deleteLead(id: number): Promise<boolean> {
    const index = this.leads.findIndex(lead => lead.id === id);
    if (index === -1) return false;

    this.leads.splice(index, 1);
    saveLeadsToFile(this.leads);
    return true;
  }

  async checkDuplicate(phone?: string | null, website?: string | null, googleMapsUrl?: string, clinicName?: string): Promise<Lead | undefined> {
    return this.leads.find(lead => {
      if (phone && lead.phone && lead.phone.replace(/\D/g, '') === phone.replace(/\D/g, '')) {
        return true;
      }
      if (googleMapsUrl && lead.googleMapsUrl && lead.googleMapsUrl === googleMapsUrl) {
        return true;
      }
      if (clinicName && lead.clinicName) {
        const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normalize(lead.clinicName) === normalize(clinicName)) {
          return true;
        }
      }
      return false;
    });
  }

  async cleanInvalidLeads(): Promise<number> {
    const initialCount = this.leads.length;
    this.leads = this.leads.filter(lead => {
      if (!lead.clinicName || lead.clinicName.trim() === '') return false;
      if (!lead.city || lead.city.trim() === '') return false;
      if (!lead.googleMapsUrl || lead.googleMapsUrl.trim() === '') return false;
      return true;
    });
    const removedCount = initialCount - this.leads.length;
    if (removedCount > 0) {
      saveLeadsToFile(this.leads);
    }
    return removedCount;
  }

  async createManyLeads(insertLeads: InsertLead[]): Promise<Lead[]> {
    const newLeads: Lead[] = insertLeads.map(insertLead => ({
      id: this.nextLeadId++,
      clinicName: insertLead.clinicName,
      contactPerson: insertLead.contactPerson ?? null,
      phone: insertLead.phone ?? null,
      email: insertLead.email ?? null,
      website: insertLead.website ?? null,
      address: insertLead.address ?? null,
      city: insertLead.city,
      state: insertLead.state ?? null,
      country: insertLead.country ?? null,
      googleMapsUrl: insertLead.googleMapsUrl,
      rating: insertLead.rating ?? null,
      notes: insertLead.notes ?? null,
      source: insertLead.source ?? "Google Places API",
      status: insertLead.status ?? "new",
      marketingOptIn: insertLead.marketingOptIn ?? "true",
      // AI Enhancement fields
      emailVerified: insertLead.emailVerified ?? "false",
      emailConfidence: insertLead.emailConfidence ?? 0,
      emailVerificationReason: insertLead.emailVerificationReason ?? null,
      score: insertLead.score ?? 0,
      quality: insertLead.quality ?? "low",
      isDuplicate: insertLead.isDuplicate ?? "false",
      duplicateOf: insertLead.duplicateOf ?? null,
      websiteConfidence: insertLead.websiteConfidence ?? 0,
      websiteDiscoveredUrl: insertLead.websiteDiscoveredUrl ?? null,
      emailRetryCount: insertLead.emailRetryCount ?? 0,
      websiteRetryCount: insertLead.websiteRetryCount ?? 0,
      syncRetryCount: insertLead.syncRetryCount ?? 0,
      lastEmailRetryAt: null,
      lastWebsiteRetryAt: null,
      // Sync fields
      syncStatus: insertLead.syncStatus ?? "pending",
      syncedAt: null,
      syncError: insertLead.syncError ?? null,
      createdAt: new Date(),
      // Email automation fields (Genius Engine)
      hasValidEmail: insertLead.hasValidEmail ?? "false",
      lastEmailExtractionTime: null,
      emailExtractionSource: insertLead.emailExtractionSource ?? null,
      lastEmailedAt: null,
      emailSequenceNumber: insertLead.emailSequenceNumber ?? 0,
      emailOptOut: insertLead.emailOptOut ?? "false",
      // Phone formatting and country fields
      countryCode: insertLead.countryCode ?? null,
      phoneFormatted: insertLead.phoneFormatted ?? null,
      // AI Email Classification fields
      aiEmailAuthScore: insertLead.aiEmailAuthScore ?? 0,
      aiEmailDeliverabilityScore: insertLead.aiEmailDeliverabilityScore ?? 0,
      aiEmailFraudRisk: insertLead.aiEmailFraudRisk ?? 0,
      aiEmailType: insertLead.aiEmailType ?? null,
      aiEmailDomain: insertLead.aiEmailDomain ?? null,
      aiEmailPersonal: insertLead.aiEmailPersonal ?? "false",
      aiEmailDisposable: insertLead.aiEmailDisposable ?? "false",
      aiEmailCatchAll: insertLead.aiEmailCatchAll ?? "false",
      // Duplicate detection v2 fields
      duplicateClusterId: insertLead.duplicateClusterId ?? null,
      duplicateConfidence: insertLead.duplicateConfidence ?? 0,
      duplicateMergedFrom: insertLead.duplicateMergedFrom ?? null,
      // AI Enrichment fields
      enrichmentStatus: insertLead.enrichmentStatus ?? "pending",
      enrichmentPhase: insertLead.enrichmentPhase ?? null,
      enrichmentScore: insertLead.enrichmentScore ?? 0,
      enrichmentLastRun: null,
      // Lead tier and campaign fields
      tier: insertLead.tier ?? null,
      fraudAlertType: insertLead.fraudAlertType ?? null,
      fraudAlertSeverity: insertLead.fraudAlertSeverity ?? null,
      tags: insertLead.tags ?? null,
    }));
    
    this.leads.push(...newLeads);
    saveLeadsToFile(this.leads);
    return newLeads;
  }

  // Get leads that need to be synced (pending or failed)
  async getUnsyncedLeads(limit?: number): Promise<Lead[]> {
    const unsynced = this.leads.filter(
      lead => lead.syncStatus === "pending" || lead.syncStatus === "failed"
    ).sort((a, b) => {
      // Prioritize pending over failed, then by createdAt
      if (a.syncStatus !== b.syncStatus) {
        return a.syncStatus === "pending" ? -1 : 1;
      }
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateA - dateB;
    });
    
    return limit ? unsynced.slice(0, limit) : unsynced;
  }

  // Update a single lead's sync status
  async updateLeadSyncStatus(leadId: number, status: SyncStatus, error?: string | null): Promise<Lead | undefined> {
    const index = this.leads.findIndex(lead => lead.id === leadId);
    if (index === -1) return undefined;

    const existingLead = this.leads[index];
    const updatedLead: Lead = {
      ...existingLead,
      syncStatus: status,
      syncedAt: status === "synced" ? new Date() : existingLead.syncedAt,
      syncError: error !== undefined ? error : (status === "synced" ? null : existingLead.syncError),
    };

    this.leads[index] = updatedLead;
    saveLeadsToFile(this.leads);
    return updatedLead;
  }

  // Bulk update sync status for multiple leads
  async bulkUpdateSyncStatus(leadIds: number[], status: SyncStatus, error?: string | null): Promise<number> {
    let updatedCount = 0;
    const now = new Date();
    
    for (const leadId of leadIds) {
      const index = this.leads.findIndex(lead => lead.id === leadId);
      if (index !== -1) {
        this.leads[index] = {
          ...this.leads[index],
          syncStatus: status,
          syncedAt: status === "synced" ? now : this.leads[index].syncedAt,
          syncError: error !== undefined ? error : (status === "synced" ? null : this.leads[index].syncError),
        };
        updatedCount++;
      }
    }
    
    if (updatedCount > 0) {
      saveLeadsToFile(this.leads);
    }
    
    return updatedCount;
  }

  // Get sync statistics for dashboard
  async getSyncStats(): Promise<SyncStats> {
    const totalLeads = this.leads.length;
    const totalSynced = this.leads.filter(l => l.syncStatus === "synced").length;
    const totalFailed = this.leads.filter(l => l.syncStatus === "failed").length;
    const totalPending = this.leads.filter(l => l.syncStatus === "pending").length;
    
    return {
      totalLeads,
      totalSynced,
      totalFailed,
      totalPending,
      lastSyncAt: this.syncState.lastSyncAt,
      lastSyncError: this.syncState.lastSyncError,
    };
  }

  // Update global sync state
  async updateSyncState(updates: Partial<SyncState>): Promise<void> {
    this.syncState = {
      ...this.syncState,
      ...updates,
    };
    saveSyncStateToFile(this.syncState);
  }

  async getMonitoredCities(): Promise<MonitoredCity[]> {
    return [...this.monitoredCities].sort((a, b) => {
      // Priority cities first
      const priorityA = a.priority === "true" ? 1 : 0;
      const priorityB = b.priority === "true" ? 1 : 0;
      if (priorityB !== priorityA) return priorityB - priorityA;
      
      // Then by creation date (newest first)
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    });
  }

  async getMonitoredCity(id: number): Promise<MonitoredCity | undefined> {
    return this.monitoredCities.find(city => city.id === id);
  }

  async addMonitoredCity(insertCity: InsertMonitoredCity): Promise<MonitoredCity> {
    const nextRun = new Date();
    nextRun.setHours(nextRun.getHours() + 24);
    
    const city: MonitoredCity = {
      id: this.nextCityId++,
      cityName: insertCity.cityName,
      state: insertCity.state ?? null,
      country: insertCity.country ?? null,
      searchQuery: insertCity.searchQuery ?? "dental clinic",
      isActive: insertCity.isActive ?? "true",
      priority: insertCity.priority ?? "false",
      lastRunAt: null,
      nextRunAt: nextRun,
      leadsFound: 0,
      createdAt: new Date(),
    };
    
    this.monitoredCities.push(city);
    saveCitiesToFile(this.monitoredCities);
    return city;
  }

  async removeMonitoredCity(id: number): Promise<boolean> {
    const index = this.monitoredCities.findIndex(city => city.id === id);
    if (index === -1) return false;

    this.monitoredCities.splice(index, 1);
    saveCitiesToFile(this.monitoredCities);
    return true;
  }

  async updateMonitoredCity(id: number, updates: Partial<MonitoredCity>): Promise<MonitoredCity | undefined> {
    const index = this.monitoredCities.findIndex(city => city.id === id);
    if (index === -1) return undefined;

    const existingCity = this.monitoredCities[index];
    const updatedCity: MonitoredCity = {
      ...existingCity,
      ...updates,
      id: existingCity.id,
      createdAt: existingCity.createdAt,
    };

    this.monitoredCities[index] = updatedCity;
    saveCitiesToFile(this.monitoredCities);
    return updatedCity;
  }

  async getAutomationSettings(): Promise<AutomationSettings> {
    return { ...this.automationSettings };
  }

  async updateAutomationSettings(updates: Partial<AutomationSettings>): Promise<AutomationSettings> {
    this.automationSettings = {
      ...this.automationSettings,
      ...updates,
      id: this.automationSettings.id,
    };
    saveSettingsToFile(this.automationSettings);
    return { ...this.automationSettings };
  }

  // AI Enhancement methods - USA Lead Radar
  async getLeadsForProcessing(options: {
    needsEmail?: boolean;
    needsScoring?: boolean;
    needsReExtraction?: boolean;  // 14-day re-extraction cycle
    maxRetries?: number;
    limit?: number;
    country?: string;  // Filter by country (default: US for USA Lead Radar)
  }): Promise<Lead[]> {
    let filtered = [...this.leads];
    
    // Filter non-duplicates only
    filtered = filtered.filter(l => l.isDuplicate !== 'true');
    
    // USA Lead Radar: Filter by country (default to US)
    const targetCountry = options.country || 'US';
    filtered = filtered.filter(l => {
      // Match country or countryCode (case-insensitive)
      const leadCountry = (l.country || l.countryCode || '').toUpperCase();
      // Also accept leads without country set (they may be US leads not yet tagged)
      return leadCountry === targetCountry || leadCountry === '' || !leadCountry;
    });
    
    // Filter by email extraction needs (leads without email)
    if (options.needsEmail) {
      filtered = filtered.filter(l => 
        (!l.email || l.email.trim() === '') && 
        l.website && l.website.trim() !== '' &&
        (l.emailRetryCount || 0) < (options.maxRetries || 3)
      );
    }
    
    // Filter for 14-day re-extraction cycle (leads with email but need refresh)
    if (options.needsReExtraction) {
      const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      filtered = filtered.filter(l => {
        // Must have email and website
        if (!l.email || l.email.trim() === '' || !l.website) return false;
        // Must have hasValidEmail=true (previously extracted successfully)
        if (l.hasValidEmail !== 'true') return false;
        // Must not have been re-extracted in last 14 days
        const lastExtraction = l.lastEmailExtractionTime ? new Date(l.lastEmailExtractionTime) : null;
        return !lastExtraction || lastExtraction < fourteenDaysAgo;
      });
    }
    
    // Filter by scoring needs
    if (options.needsScoring) {
      filtered = filtered.filter(l => 
        l.score === 0 || l.score === undefined || l.score === null
      );
    }
    
    // Prioritize: leads with websites, then by rating
    filtered.sort((a, b) => {
      // Leads with websites first
      const hasWebsiteA = a.website && a.website.trim() !== '' ? 1 : 0;
      const hasWebsiteB = b.website && b.website.trim() !== '' ? 1 : 0;
      if (hasWebsiteA !== hasWebsiteB) return hasWebsiteB - hasWebsiteA;
      
      // Then by rating
      const ratingA = a.rating || 0;
      const ratingB = b.rating || 0;
      if (ratingA !== ratingB) return ratingB - ratingA;
      
      // Then by retry count (fewer retries first)
      const retryA = a.emailRetryCount || 0;
      const retryB = b.emailRetryCount || 0;
      return retryA - retryB;
    });
    
    return options.limit ? filtered.slice(0, options.limit) : filtered;
  }

  async getAIEnhancementStats(): Promise<AIEnhancementStats> {
    const leads = this.leads;
    const totalLeads = leads.length;
    const leadsWithVerifiedEmail = leads.filter(l => l.emailVerified === 'true').length;
    const leadsWithEmail = leads.filter(l => l.email && l.email.trim() !== '').length;
    const highQualityLeads = leads.filter(l => l.quality === 'high').length;
    const mediumQualityLeads = leads.filter(l => l.quality === 'medium').length;
    const lowQualityLeads = leads.filter(l => l.quality === 'low' || !l.quality).length;
    const duplicateCount = leads.filter(l => l.isDuplicate === 'true').length;
    
    const totalScore = leads.reduce((sum, l) => sum + (l.score || 0), 0);
    const averageScore = totalLeads > 0 ? Math.round(totalScore / totalLeads) : 0;
    
    return {
      totalLeads,
      leadsWithVerifiedEmail,
      leadsWithEmail,
      highQualityLeads,
      mediumQualityLeads,
      lowQualityLeads,
      duplicateCount,
      averageScore
    };
  }

  async getNonDuplicateLeads(): Promise<Lead[]> {
    return this.leads.filter(l => l.isDuplicate !== 'true');
  }
}

export const storage = new MemStorage();
