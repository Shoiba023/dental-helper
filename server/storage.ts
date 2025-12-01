import { type User, type InsertUser, type Lead, type InsertLead, type UpdateLead } from "@shared/schema";
import { randomUUID } from "crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

const LEADS_FILE = join(process.cwd(), "data", "leads.json");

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
  checkDuplicate(phone?: string | null, website?: string | null, googleMapsUrl?: string): Promise<Lead | undefined>;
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

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private leads: Lead[];
  private nextLeadId: number;

  constructor() {
    this.users = new Map();
    this.leads = loadLeadsFromFile();
    this.nextLeadId = this.leads.length > 0 
      ? Math.max(...this.leads.map(l => l.id)) + 1 
      : 1;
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

  async checkDuplicate(phone?: string | null, website?: string | null, googleMapsUrl?: string): Promise<Lead | undefined> {
    return this.leads.find(lead => {
      if (phone && lead.phone && lead.phone.replace(/\D/g, '') === phone.replace(/\D/g, '')) {
        return true;
      }
      if (website && lead.website && lead.website.toLowerCase() === website.toLowerCase()) {
        return true;
      }
      if (googleMapsUrl && lead.googleMapsUrl && lead.googleMapsUrl === googleMapsUrl) {
        return true;
      }
      return false;
    });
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
}

export const storage = new MemStorage();
