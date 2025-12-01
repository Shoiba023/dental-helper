import { type User, type InsertUser, type Lead, type InsertLead } from "@shared/schema";
import { randomUUID } from "crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

const LEADS_FILE = join(process.cwd(), "data", "leads.json");

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getAllLeads(filters?: { city?: string; search?: string }): Promise<Lead[]>;
  createLead(lead: InsertLead): Promise<Lead>;
  createManyLeads(leads: InsertLead[]): Promise<Lead[]>;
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

  async getAllLeads(filters?: { city?: string; search?: string }): Promise<Lead[]> {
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
    
    return result.sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    });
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
      createdAt: new Date(),
    };
    
    this.leads.push(lead);
    saveLeadsToFile(this.leads);
    return lead;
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
      createdAt: new Date(),
    }));
    
    this.leads.push(...newLeads);
    saveLeadsToFile(this.leads);
    return newLeads;
  }
}

export const storage = new MemStorage();
