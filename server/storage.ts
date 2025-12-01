import { type User, type InsertUser, type Lead, type InsertLead, type UpdateLead, type MonitoredCity, type InsertMonitoredCity, type AutomationSettings } from "@shared/schema";
import { randomUUID } from "crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

const LEADS_FILE = join(process.cwd(), "data", "leads.json");
const CITIES_FILE = join(process.cwd(), "data", "monitored_cities.json");
const SETTINGS_FILE = join(process.cwd(), "data", "automation_settings.json");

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
        createdAt: lead.createdAt ? new Date(lead.createdAt) : new Date(),
      }));
    }
  } catch (error) {
    console.error("Error loading leads from file:", error);
  }
  return [];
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
      country: insertLead.country ?? null,
      googleMapsUrl: insertLead.googleMapsUrl,
      rating: insertLead.rating ?? null,
      notes: insertLead.notes ?? null,
      source: insertLead.source ?? "Google Maps",
      status: insertLead.status ?? "new",
      createdAt: new Date(),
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
      country: data.country !== undefined ? data.country : existingLead.country,
      googleMapsUrl: data.googleMapsUrl ?? existingLead.googleMapsUrl,
      rating: data.rating !== undefined ? data.rating : existingLead.rating,
      notes: data.notes !== undefined ? data.notes : existingLead.notes,
      source: data.source ?? existingLead.source,
      status: data.status ?? existingLead.status,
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
      country: insertLead.country ?? null,
      googleMapsUrl: insertLead.googleMapsUrl,
      rating: insertLead.rating ?? null,
      notes: insertLead.notes ?? null,
      source: insertLead.source ?? "Google Places API",
      status: insertLead.status ?? "new",
      createdAt: new Date(),
    }));
    
    this.leads.push(...newLeads);
    saveLeadsToFile(this.leads);
    return newLeads;
  }

  async getMonitoredCities(): Promise<MonitoredCity[]> {
    return [...this.monitoredCities].sort((a, b) => {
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
      country: insertCity.country ?? null,
      searchQuery: insertCity.searchQuery ?? "dental clinic",
      isActive: insertCity.isActive ?? "true",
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
}

export const storage = new MemStorage();
