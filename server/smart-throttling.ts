/**
 * SMART THROTTLING SYSTEM
 * 
 * Protects sender reputation by:
 * - Tracking bounce rates and complaints
 * - Adjusting send volume based on reputation score
 * - Pausing sends when thresholds exceeded
 * - Gradual ramp-up for new sending periods
 */

import * as fs from 'fs';
import * as path from 'path';

export interface ThrottleState {
  reputationScore: number;    // 0-100, higher is better
  currentBatchSize: number;   // Current emails per cycle
  maxBatchSize: number;       // Maximum emails per cycle
  minBatchSize: number;       // Minimum emails per cycle
  pausedUntil: string | null; // ISO string if paused
  dailyStats: {
    date: string;
    sent: number;
    bounced: number;
    complaints: number;
    opens: number;
    clicks: number;
  };
  weeklyStats: {
    sent: number;
    bounced: number;
    complaints: number;
    avgBounceRate: number;
    avgComplaintRate: number;
  };
  lastUpdated: string;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const THROTTLE_FILE = path.join(DATA_DIR, 'throttle_state.json');

// Thresholds
const MAX_BOUNCE_RATE = 0.05;     // 5% bounce rate triggers slowdown
const MAX_COMPLAINT_RATE = 0.001; // 0.1% complaint rate triggers slowdown
const PAUSE_THRESHOLD_BOUNCES = 0.10;    // 10% bounces = pause
const PAUSE_THRESHOLD_COMPLAINTS = 0.005; // 0.5% complaints = pause
const PAUSE_DURATION_HOURS = 4;   // Pause for 4 hours when threshold exceeded
const RAMP_UP_PERCENT = 0.1;      // Increase by 10% when reputation good
const RAMP_DOWN_PERCENT = 0.25;   // Decrease by 25% when reputation bad

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getDefaultState(): ThrottleState {
  const today = new Date().toISOString().split('T')[0];
  return {
    reputationScore: 100,
    currentBatchSize: 116,
    maxBatchSize: 150,
    minBatchSize: 20,
    pausedUntil: null,
    dailyStats: {
      date: today,
      sent: 0,
      bounced: 0,
      complaints: 0,
      opens: 0,
      clicks: 0,
    },
    weeklyStats: {
      sent: 0,
      bounced: 0,
      complaints: 0,
      avgBounceRate: 0,
      avgComplaintRate: 0,
    },
    lastUpdated: new Date().toISOString(),
  };
}

function loadThrottleState(): ThrottleState {
  ensureDataDir();
  if (fs.existsSync(THROTTLE_FILE)) {
    try {
      const state = JSON.parse(fs.readFileSync(THROTTLE_FILE, 'utf-8'));
      
      // Reset daily stats if new day
      const today = new Date().toISOString().split('T')[0];
      if (state.dailyStats.date !== today) {
        // Add yesterday's stats to weekly
        state.weeklyStats.sent += state.dailyStats.sent;
        state.weeklyStats.bounced += state.dailyStats.bounced;
        state.weeklyStats.complaints += state.dailyStats.complaints;
        
        // Recalculate weekly averages
        if (state.weeklyStats.sent > 0) {
          state.weeklyStats.avgBounceRate = state.weeklyStats.bounced / state.weeklyStats.sent;
          state.weeklyStats.avgComplaintRate = state.weeklyStats.complaints / state.weeklyStats.sent;
        }
        
        // Reset daily
        state.dailyStats = {
          date: today,
          sent: 0,
          bounced: 0,
          complaints: 0,
          opens: 0,
          clicks: 0,
        };
      }
      
      return state;
    } catch {
      return getDefaultState();
    }
  }
  return getDefaultState();
}

function saveThrottleState(state: ThrottleState): void {
  ensureDataDir();
  state.lastUpdated = new Date().toISOString();
  const tempFile = THROTTLE_FILE + '.tmp';
  fs.writeFileSync(tempFile, JSON.stringify(state, null, 2));
  fs.renameSync(tempFile, THROTTLE_FILE);
}

/**
 * Check if sending is currently paused
 */
export function isSendingPaused(): { paused: boolean; resumesAt: string | null; reason: string | null } {
  const state = loadThrottleState();
  
  if (!state.pausedUntil) {
    return { paused: false, resumesAt: null, reason: null };
  }
  
  const pausedUntil = new Date(state.pausedUntil);
  if (Date.now() >= pausedUntil.getTime()) {
    // Pause expired, clear it
    state.pausedUntil = null;
    saveThrottleState(state);
    return { paused: false, resumesAt: null, reason: null };
  }
  
  return {
    paused: true,
    resumesAt: state.pausedUntil,
    reason: 'Reputation protection - high bounce/complaint rate detected',
  };
}

/**
 * Get current batch size based on reputation
 */
export function getCurrentBatchSize(): number {
  const state = loadThrottleState();
  
  // Check if paused
  if (state.pausedUntil && new Date(state.pausedUntil) > new Date()) {
    return 0;
  }
  
  return state.currentBatchSize;
}

/**
 * Record sent emails
 */
export function recordSent(count: number): void {
  const state = loadThrottleState();
  state.dailyStats.sent += count;
  saveThrottleState(state);
}

/**
 * Record bounced emails and adjust throttle
 */
export function recordBounces(count: number): ThrottleState {
  const state = loadThrottleState();
  state.dailyStats.bounced += count;
  
  // Calculate current bounce rate
  const bounceRate = state.dailyStats.sent > 0 
    ? state.dailyStats.bounced / state.dailyStats.sent 
    : 0;
  
  // Check if we need to pause
  if (bounceRate >= PAUSE_THRESHOLD_BOUNCES) {
    const pauseUntil = new Date(Date.now() + PAUSE_DURATION_HOURS * 60 * 60 * 1000);
    state.pausedUntil = pauseUntil.toISOString();
    state.reputationScore = Math.max(0, state.reputationScore - 20);
    console.log(`[THROTTLE] PAUSED until ${pauseUntil.toISOString()} - bounce rate: ${(bounceRate * 100).toFixed(2)}%`);
  }
  // Check if we need to slow down
  else if (bounceRate >= MAX_BOUNCE_RATE) {
    const reduction = Math.floor(state.currentBatchSize * RAMP_DOWN_PERCENT);
    state.currentBatchSize = Math.max(state.minBatchSize, state.currentBatchSize - reduction);
    state.reputationScore = Math.max(0, state.reputationScore - 10);
    console.log(`[THROTTLE] Reduced batch size to ${state.currentBatchSize} - bounce rate: ${(bounceRate * 100).toFixed(2)}%`);
  }
  
  saveThrottleState(state);
  return state;
}

/**
 * Record complaints and adjust throttle
 */
export function recordComplaints(count: number): ThrottleState {
  const state = loadThrottleState();
  state.dailyStats.complaints += count;
  
  // Calculate current complaint rate
  const complaintRate = state.dailyStats.sent > 0 
    ? state.dailyStats.complaints / state.dailyStats.sent 
    : 0;
  
  // Check if we need to pause
  if (complaintRate >= PAUSE_THRESHOLD_COMPLAINTS) {
    const pauseUntil = new Date(Date.now() + PAUSE_DURATION_HOURS * 2 * 60 * 60 * 1000); // Double pause for complaints
    state.pausedUntil = pauseUntil.toISOString();
    state.reputationScore = Math.max(0, state.reputationScore - 30);
    console.log(`[THROTTLE] PAUSED until ${pauseUntil.toISOString()} - complaint rate: ${(complaintRate * 100).toFixed(4)}%`);
  }
  // Check if we need to slow down
  else if (complaintRate >= MAX_COMPLAINT_RATE) {
    const reduction = Math.floor(state.currentBatchSize * RAMP_DOWN_PERCENT);
    state.currentBatchSize = Math.max(state.minBatchSize, state.currentBatchSize - reduction);
    state.reputationScore = Math.max(0, state.reputationScore - 15);
    console.log(`[THROTTLE] Reduced batch size to ${state.currentBatchSize} - complaint rate: ${(complaintRate * 100).toFixed(4)}%`);
  }
  
  saveThrottleState(state);
  return state;
}

/**
 * Record positive engagement (opens/clicks) - can increase batch size
 */
export function recordPositiveEngagement(opens: number, clicks: number): ThrottleState {
  const state = loadThrottleState();
  state.dailyStats.opens += opens;
  state.dailyStats.clicks += clicks;
  
  // Calculate engagement rate
  const engagementRate = state.dailyStats.sent > 0 
    ? (state.dailyStats.opens + state.dailyStats.clicks * 2) / state.dailyStats.sent 
    : 0;
  
  // If engagement is good and reputation is recovering, increase batch size
  if (engagementRate > 0.2 && state.reputationScore >= 80) {
    const increase = Math.floor(state.currentBatchSize * RAMP_UP_PERCENT);
    state.currentBatchSize = Math.min(state.maxBatchSize, state.currentBatchSize + increase);
    state.reputationScore = Math.min(100, state.reputationScore + 2);
    console.log(`[THROTTLE] Increased batch size to ${state.currentBatchSize} - good engagement`);
  }
  
  saveThrottleState(state);
  return state;
}

/**
 * Get throttle status for dashboard
 */
export function getThrottleStatus(): {
  isActive: boolean;
  isPaused: boolean;
  pausedUntil: string | null;
  reputationScore: number;
  currentBatchSize: number;
  maxBatchSize: number;
  dailyStats: ThrottleState['dailyStats'];
  bounceRate: number;
  complaintRate: number;
  engagementRate: number;
} {
  const state = loadThrottleState();
  const paused = isSendingPaused();
  
  const bounceRate = state.dailyStats.sent > 0 
    ? state.dailyStats.bounced / state.dailyStats.sent 
    : 0;
    
  const complaintRate = state.dailyStats.sent > 0 
    ? state.dailyStats.complaints / state.dailyStats.sent 
    : 0;
    
  const engagementRate = state.dailyStats.sent > 0 
    ? (state.dailyStats.opens + state.dailyStats.clicks) / state.dailyStats.sent 
    : 0;
  
  return {
    isActive: true,
    isPaused: paused.paused,
    pausedUntil: paused.resumesAt,
    reputationScore: state.reputationScore,
    currentBatchSize: state.currentBatchSize,
    maxBatchSize: state.maxBatchSize,
    dailyStats: state.dailyStats,
    bounceRate,
    complaintRate,
    engagementRate,
  };
}

/**
 * Reset throttle state (for manual intervention)
 */
export function resetThrottle(): ThrottleState {
  const state = getDefaultState();
  saveThrottleState(state);
  console.log('[THROTTLE] State reset to defaults');
  return state;
}
