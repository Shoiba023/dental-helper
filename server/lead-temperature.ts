/**
 * LEAD TEMPERATURE DETECTION SYSTEM
 * 
 * Automatically classifies leads into temperature categories:
 * - HOT: High engagement, ready to buy
 * - WARM: Some engagement, needs nurturing
 * - COLD: Low engagement, needs re-activation
 * - DEAD: No response, unsubscribed, or invalid
 */

import type { Lead } from '@shared/schema';
import * as fs from 'fs';
import * as path from 'path';

export type LeadTemperature = 'hot' | 'warm' | 'cold' | 'dead';

export interface TemperatureData {
  leadId: number;
  temperature: LeadTemperature;
  score: number;           // 0-100 engagement score
  lastActivity: string | null;
  signals: {
    opened: number;
    clicked: number;
    replied: boolean;
    booked: boolean;
    bounced: boolean;
    unsubscribed: boolean;
  };
  updatedAt: string;
}

interface EngagementStore {
  leads: Record<number, TemperatureData>;
  lastUpdated: string;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const ENGAGEMENT_FILE = path.join(DATA_DIR, 'lead_engagement.json');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadEngagementStore(): EngagementStore {
  ensureDataDir();
  if (fs.existsSync(ENGAGEMENT_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(ENGAGEMENT_FILE, 'utf-8'));
    } catch {
      return { leads: {}, lastUpdated: new Date().toISOString() };
    }
  }
  return { leads: {}, lastUpdated: new Date().toISOString() };
}

function saveEngagementStore(store: EngagementStore): void {
  ensureDataDir();
  const tempFile = ENGAGEMENT_FILE + '.tmp';
  fs.writeFileSync(tempFile, JSON.stringify(store, null, 2));
  fs.renameSync(tempFile, ENGAGEMENT_FILE);
}

/**
 * Calculate temperature from engagement signals
 */
function calculateTemperature(signals: TemperatureData['signals']): { temperature: LeadTemperature; score: number } {
  // Dead signals (immediate classification)
  if (signals.unsubscribed || signals.bounced) {
    return { temperature: 'dead', score: 0 };
  }
  
  // Calculate engagement score
  let score = 0;
  
  // Opens: 5 points each, max 25
  score += Math.min(25, signals.opened * 5);
  
  // Clicks: 15 points each, max 45
  score += Math.min(45, signals.clicked * 15);
  
  // Reply: 20 points
  if (signals.replied) score += 20;
  
  // Booking: 50 points (instant hot)
  if (signals.booked) score += 50;
  
  // Determine temperature
  let temperature: LeadTemperature;
  if (signals.booked || signals.replied || score >= 60) {
    temperature = 'hot';
  } else if (signals.clicked > 0 || score >= 30) {
    temperature = 'warm';
  } else if (signals.opened > 0 || score >= 10) {
    temperature = 'cold';
  } else {
    temperature = 'cold';
  }
  
  return { temperature, score: Math.min(100, score) };
}

/**
 * Initialize or get lead temperature data
 */
export function getLeadTemperature(leadId: number): TemperatureData {
  const store = loadEngagementStore();
  
  if (store.leads[leadId]) {
    return store.leads[leadId];
  }
  
  // Initialize new lead as cold
  const newData: TemperatureData = {
    leadId,
    temperature: 'cold',
    score: 0,
    lastActivity: null,
    signals: {
      opened: 0,
      clicked: 0,
      replied: false,
      booked: false,
      bounced: false,
      unsubscribed: false,
    },
    updatedAt: new Date().toISOString(),
  };
  
  store.leads[leadId] = newData;
  saveEngagementStore(store);
  
  return newData;
}

/**
 * Record an email open
 */
export function recordEmailOpen(leadId: number): TemperatureData {
  const store = loadEngagementStore();
  const data = store.leads[leadId] || getLeadTemperature(leadId);
  
  data.signals.opened++;
  data.lastActivity = new Date().toISOString();
  
  const { temperature, score } = calculateTemperature(data.signals);
  data.temperature = temperature;
  data.score = score;
  data.updatedAt = new Date().toISOString();
  
  store.leads[leadId] = data;
  store.lastUpdated = new Date().toISOString();
  saveEngagementStore(store);
  
  return data;
}

/**
 * Record a link click
 */
export function recordClick(leadId: number): TemperatureData {
  const store = loadEngagementStore();
  const data = store.leads[leadId] || getLeadTemperature(leadId);
  
  data.signals.clicked++;
  data.lastActivity = new Date().toISOString();
  
  const { temperature, score } = calculateTemperature(data.signals);
  data.temperature = temperature;
  data.score = score;
  data.updatedAt = new Date().toISOString();
  
  store.leads[leadId] = data;
  store.lastUpdated = new Date().toISOString();
  saveEngagementStore(store);
  
  return data;
}

/**
 * Record a reply
 */
export function recordReply(leadId: number): TemperatureData {
  const store = loadEngagementStore();
  const data = store.leads[leadId] || getLeadTemperature(leadId);
  
  data.signals.replied = true;
  data.lastActivity = new Date().toISOString();
  
  const { temperature, score } = calculateTemperature(data.signals);
  data.temperature = temperature;
  data.score = score;
  data.updatedAt = new Date().toISOString();
  
  store.leads[leadId] = data;
  store.lastUpdated = new Date().toISOString();
  saveEngagementStore(store);
  
  return data;
}

/**
 * Record a demo booking
 */
export function recordBooking(leadId: number): TemperatureData {
  const store = loadEngagementStore();
  const data = store.leads[leadId] || getLeadTemperature(leadId);
  
  data.signals.booked = true;
  data.lastActivity = new Date().toISOString();
  
  const { temperature, score } = calculateTemperature(data.signals);
  data.temperature = temperature;
  data.score = score;
  data.updatedAt = new Date().toISOString();
  
  store.leads[leadId] = data;
  store.lastUpdated = new Date().toISOString();
  saveEngagementStore(store);
  
  return data;
}

/**
 * Record a bounce
 */
export function recordBounce(leadId: number): TemperatureData {
  const store = loadEngagementStore();
  const data = store.leads[leadId] || getLeadTemperature(leadId);
  
  data.signals.bounced = true;
  data.lastActivity = new Date().toISOString();
  
  const { temperature, score } = calculateTemperature(data.signals);
  data.temperature = temperature;
  data.score = score;
  data.updatedAt = new Date().toISOString();
  
  store.leads[leadId] = data;
  store.lastUpdated = new Date().toISOString();
  saveEngagementStore(store);
  
  return data;
}

/**
 * Record an unsubscribe
 */
export function recordUnsubscribe(leadId: number): TemperatureData {
  const store = loadEngagementStore();
  const data = store.leads[leadId] || getLeadTemperature(leadId);
  
  data.signals.unsubscribed = true;
  data.lastActivity = new Date().toISOString();
  
  const { temperature, score } = calculateTemperature(data.signals);
  data.temperature = temperature;
  data.score = score;
  data.updatedAt = new Date().toISOString();
  
  store.leads[leadId] = data;
  store.lastUpdated = new Date().toISOString();
  saveEngagementStore(store);
  
  return data;
}

/**
 * Get all leads by temperature
 */
export function getLeadsByTemperature(): {
  hot: number[];
  warm: number[];
  cold: number[];
  dead: number[];
  stats: { hot: number; warm: number; cold: number; dead: number };
} {
  const store = loadEngagementStore();
  
  const result = {
    hot: [] as number[],
    warm: [] as number[],
    cold: [] as number[],
    dead: [] as number[],
    stats: { hot: 0, warm: 0, cold: 0, dead: 0 },
  };
  
  for (const [leadId, data] of Object.entries(store.leads)) {
    const id = parseInt(leadId);
    result[data.temperature].push(id);
    result.stats[data.temperature]++;
  }
  
  return result;
}

/**
 * Get temperature summary for reporting
 */
export function getTemperatureSummary(): {
  totalTracked: number;
  byTemperature: { hot: number; warm: number; cold: number; dead: number };
  avgEngagement: number;
  topEngaged: Array<{ leadId: number; score: number; temperature: LeadTemperature }>;
} {
  const store = loadEngagementStore();
  const leads = Object.values(store.leads);
  
  const byTemperature = { hot: 0, warm: 0, cold: 0, dead: 0 };
  let totalScore = 0;
  
  for (const lead of leads) {
    byTemperature[lead.temperature]++;
    totalScore += lead.score;
  }
  
  // Get top 10 engaged leads
  const topEngaged = leads
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map(l => ({ leadId: l.leadId, score: l.score, temperature: l.temperature }));
  
  return {
    totalTracked: leads.length,
    byTemperature,
    avgEngagement: leads.length > 0 ? Math.round(totalScore / leads.length) : 0,
    topEngaged,
  };
}
