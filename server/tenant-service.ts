import { 
  Tenant, 
  TenantUser, 
  Location,
  InsertTenant,
  InsertTenantUser,
  PLAN_LIMITS,
  PLAN_FEATURES,
  ROLE_PERMISSIONS,
  SubscriptionPlan,
  UserRole,
} from "../shared/tenant-schema";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const TENANTS_FILE = path.join(DATA_DIR, "tenants.json");
const TENANT_USERS_FILE = path.join(DATA_DIR, "tenant_users.json");
const LOCATIONS_FILE = path.join(DATA_DIR, "locations.json");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadTenants(): Tenant[] {
  ensureDataDir();
  try {
    if (fs.existsSync(TENANTS_FILE)) {
      return JSON.parse(fs.readFileSync(TENANTS_FILE, "utf-8"));
    }
  } catch (error) {
    console.error("[TENANT] Error loading tenants:", error);
  }
  return [];
}

function saveTenants(tenants: Tenant[]) {
  ensureDataDir();
  fs.writeFileSync(TENANTS_FILE, JSON.stringify(tenants, null, 2));
}

function loadTenantUsers(): TenantUser[] {
  ensureDataDir();
  try {
    if (fs.existsSync(TENANT_USERS_FILE)) {
      return JSON.parse(fs.readFileSync(TENANT_USERS_FILE, "utf-8"));
    }
  } catch (error) {
    console.error("[TENANT] Error loading tenant users:", error);
  }
  return [];
}

function saveTenantUsers(users: TenantUser[]) {
  ensureDataDir();
  fs.writeFileSync(TENANT_USERS_FILE, JSON.stringify(users, null, 2));
}

function loadLocations(): Location[] {
  ensureDataDir();
  try {
    if (fs.existsSync(LOCATIONS_FILE)) {
      return JSON.parse(fs.readFileSync(LOCATIONS_FILE, "utf-8"));
    }
  } catch (error) {
    console.error("[TENANT] Error loading locations:", error);
  }
  return [];
}

function saveLocations(locations: Location[]) {
  ensureDataDir();
  fs.writeFileSync(LOCATIONS_FILE, JSON.stringify(locations, null, 2));
}

export class TenantService {
  async createTenant(data: InsertTenant): Promise<Tenant> {
    const tenants = loadTenants();
    
    const existingSlug = tenants.find(t => t.slug === data.slug);
    if (existingSlug) {
      throw new Error("Tenant slug already exists");
    }
    
    const now = new Date().toISOString();
    const tenant: Tenant = {
      id: `tenant_${Date.now()}`,
      ...data,
      createdAt: now,
      updatedAt: now,
      settings: {
        ...data.settings,
        limits: PLAN_LIMITS[data.plan],
        features: PLAN_FEATURES[data.plan],
      },
    };
    
    tenants.push(tenant);
    saveTenants(tenants);
    
    console.log(`[TENANT] Created tenant: ${tenant.name} (${tenant.id})`);
    return tenant;
  }
  
  async getTenant(id: string): Promise<Tenant | null> {
    const tenants = loadTenants();
    return tenants.find(t => t.id === id) || null;
  }
  
  async getTenantBySlug(slug: string): Promise<Tenant | null> {
    const tenants = loadTenants();
    return tenants.find(t => t.slug === slug) || null;
  }
  
  async updateTenant(id: string, updates: Partial<Tenant>): Promise<Tenant | null> {
    const tenants = loadTenants();
    const index = tenants.findIndex(t => t.id === id);
    
    if (index === -1) return null;
    
    tenants[index] = {
      ...tenants[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    
    saveTenants(tenants);
    return tenants[index];
  }
  
  async listTenants(filters?: { status?: string; plan?: string }): Promise<Tenant[]> {
    let tenants = loadTenants();
    
    if (filters?.status) {
      tenants = tenants.filter(t => t.status === filters.status);
    }
    if (filters?.plan) {
      tenants = tenants.filter(t => t.plan === filters.plan);
    }
    
    return tenants;
  }
  
  async addUserToTenant(data: InsertTenantUser): Promise<TenantUser> {
    const users = loadTenantUsers();
    
    const existing = users.find(
      u => u.tenantId === data.tenantId && u.email === data.email
    );
    if (existing) {
      throw new Error("User already exists in this tenant");
    }
    
    const user: TenantUser = {
      id: `tu_${Date.now()}`,
      ...data,
      invitedAt: new Date().toISOString(),
      permissions: ROLE_PERMISSIONS[data.role],
    };
    
    users.push(user);
    saveTenantUsers(users);
    
    console.log(`[TENANT] Added user ${data.email} to tenant ${data.tenantId}`);
    return user;
  }
  
  async getTenantUsers(tenantId: string): Promise<TenantUser[]> {
    const users = loadTenantUsers();
    return users.filter(u => u.tenantId === tenantId);
  }
  
  async updateUserRole(userId: string, role: UserRole): Promise<TenantUser | null> {
    const users = loadTenantUsers();
    const index = users.findIndex(u => u.id === userId);
    
    if (index === -1) return null;
    
    users[index] = {
      ...users[index],
      role,
      permissions: ROLE_PERMISSIONS[role],
    };
    
    saveTenantUsers(users);
    return users[index];
  }
  
  async removeUserFromTenant(userId: string): Promise<boolean> {
    const users = loadTenantUsers();
    const index = users.findIndex(u => u.id === userId);
    
    if (index === -1) return false;
    
    users.splice(index, 1);
    saveTenantUsers(users);
    return true;
  }
  
  async createLocation(tenantId: string, data: Omit<Location, "id" | "tenantId" | "createdAt">): Promise<Location> {
    const locations = loadLocations();
    const tenant = await this.getTenant(tenantId);
    
    if (!tenant) {
      throw new Error("Tenant not found");
    }
    
    const tenantLocations = locations.filter(l => l.tenantId === tenantId);
    if (tenantLocations.length >= tenant.settings.limits.maxLocations) {
      throw new Error(`Maximum locations (${tenant.settings.limits.maxLocations}) reached for this plan`);
    }
    
    const location: Location = {
      id: `loc_${Date.now()}`,
      tenantId,
      ...data,
      createdAt: new Date().toISOString(),
    };
    
    locations.push(location);
    saveLocations(locations);
    
    console.log(`[TENANT] Created location ${location.name} for tenant ${tenantId}`);
    return location;
  }
  
  async getTenantLocations(tenantId: string): Promise<Location[]> {
    const locations = loadLocations();
    return locations.filter(l => l.tenantId === tenantId);
  }
  
  async upgradePlan(tenantId: string, newPlan: SubscriptionPlan): Promise<Tenant | null> {
    const tenant = await this.getTenant(tenantId);
    if (!tenant) return null;
    
    return this.updateTenant(tenantId, {
      plan: newPlan,
      settings: {
        ...tenant.settings,
        limits: PLAN_LIMITS[newPlan],
        features: PLAN_FEATURES[newPlan],
      },
    });
  }
  
  async getGlobalMetrics(): Promise<{
    totalTenants: number;
    activeTenants: number;
    trialTenants: number;
    byPlan: Record<string, number>;
    totalUsers: number;
    totalLocations: number;
    recentSignups: number;
  }> {
    const tenants = loadTenants();
    const users = loadTenantUsers();
    const locations = loadLocations();
    
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    
    const byPlan: Record<string, number> = {};
    for (const tenant of tenants) {
      byPlan[tenant.plan] = (byPlan[tenant.plan] || 0) + 1;
    }
    
    return {
      totalTenants: tenants.length,
      activeTenants: tenants.filter(t => t.status === "active").length,
      trialTenants: tenants.filter(t => t.status === "trial").length,
      byPlan,
      totalUsers: users.length,
      totalLocations: locations.length,
      recentSignups: tenants.filter(
        t => new Date(t.createdAt) > thirtyDaysAgo
      ).length,
    };
  }
  
  hasPermission(user: TenantUser, permission: string): boolean {
    return user.permissions.includes(permission) || 
           user.permissions.includes("manage:tenant");
  }
}

export const tenantService = new TenantService();
export default tenantService;
