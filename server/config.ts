/**
 * Configuration module for DentalMapsHelper
 * Validates required environment variables at startup and exposes health flags
 */

export interface SyncConfig {
  url: string;
  apiKey: string;
  configured: boolean;
}

export interface PlacesConfig {
  apiKey: string;
  configured: boolean;
}

export interface AppConfig {
  sync: SyncConfig;
  places: PlacesConfig;
  isHealthy: boolean;
  errors: string[];
}

// Health status for the application
let appConfig: AppConfig | null = null;

function log(level: "info" | "warn" | "error", message: string): void {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [CONFIG] [${level.toUpperCase()}]`;
  
  if (level === "error") {
    console.error(`${prefix} ${message}`);
  } else if (level === "warn") {
    console.warn(`${prefix} ${message}`);
  } else {
    console.log(`${prefix} ${message}`);
  }
}

/**
 * Validates and initializes configuration at startup
 * Logs clear errors if required variables are missing
 */
export function initializeConfig(): AppConfig {
  const errors: string[] = [];
  
  // Sync configuration
  const DLG_IMPORT_URL = process.env.DLG_IMPORT_URL;
  const DLG_IMPORT_API_KEY = process.env.DLG_IMPORT_API_KEY;
  
  const syncConfigured = !!(DLG_IMPORT_URL && DLG_IMPORT_API_KEY);
  
  if (!DLG_IMPORT_URL) {
    log("warn", "DLG_IMPORT_URL not set - DentalLeadGenius sync will be disabled");
    errors.push("DLG_IMPORT_URL not configured");
  }
  
  if (!DLG_IMPORT_API_KEY) {
    log("warn", "DLG_IMPORT_API_KEY not set - DentalLeadGenius sync will be disabled");
    errors.push("DLG_IMPORT_API_KEY not configured");
  }
  
  if (syncConfigured) {
    log("info", `Sync configured: ${DLG_IMPORT_URL}`);
  }
  
  // Places API configuration
  const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
  const placesConfigured = !!GOOGLE_MAPS_API_KEY;
  
  if (!GOOGLE_MAPS_API_KEY) {
    log("warn", "GOOGLE_MAPS_API_KEY not set - Google Places import will be disabled");
    errors.push("GOOGLE_MAPS_API_KEY not configured");
  } else {
    log("info", "Google Places API configured");
  }
  
  appConfig = {
    sync: {
      url: DLG_IMPORT_URL || "",
      apiKey: DLG_IMPORT_API_KEY || "",
      configured: syncConfigured,
    },
    places: {
      apiKey: GOOGLE_MAPS_API_KEY || "",
      configured: placesConfigured,
    },
    isHealthy: true, // App can run even without sync/places
    errors,
  };
  
  log("info", `Configuration initialized - Sync: ${syncConfigured ? "enabled" : "disabled"}, Places: ${placesConfigured ? "enabled" : "disabled"}`);
  
  return appConfig;
}

/**
 * Get current application configuration
 * Throws if config not initialized
 */
export function getConfig(): AppConfig {
  if (!appConfig) {
    return initializeConfig();
  }
  return appConfig;
}

/**
 * Check if sync is properly configured
 */
export function isSyncConfigured(): boolean {
  const config = getConfig();
  return config.sync.configured;
}

/**
 * Check if Places API is configured
 */
export function isPlacesConfigured(): boolean {
  const config = getConfig();
  return config.places.configured;
}

/**
 * Get sync URL
 */
export function getSyncUrl(): string {
  const config = getConfig();
  return config.sync.url;
}

/**
 * Get sync API key
 */
export function getSyncApiKey(): string {
  const config = getConfig();
  return config.sync.apiKey;
}

/**
 * Get Places API key
 */
export function getPlacesApiKey(): string {
  const config = getConfig();
  return config.places.apiKey;
}

/**
 * Get health status for the application
 */
export function getHealthStatus(): {
  ok: boolean;
  db: string;
  syncConfig: string;
  placesApi: string;
  errors: string[];
} {
  const config = getConfig();
  
  return {
    ok: config.isHealthy,
    db: "file-based", // Using file-based JSON storage
    syncConfig: config.sync.configured ? "configured" : "missing",
    placesApi: config.places.configured ? "configured" : "missing",
    errors: config.errors,
  };
}
