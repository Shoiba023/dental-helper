/**
 * DAILY PERFORMANCE REPORTING SYSTEM
 * 
 * Tracks and reports on both HELPER and GENIUS agent performance
 * 
 * Metrics tracked:
 * - Leads collected (HELPER)
 * - Leads validated and cleaned
 * - Emails sent (GENIUS)
 * - Open/click/reply rates
 * - Demo bookings
 * - Conversion funnel
 */

import * as fs from 'fs';
import * as path from 'path';
import { getTemperatureSummary } from './lead-temperature';
import { getThrottleStatus } from './smart-throttling';

export interface DailyPerformance {
  date: string;
  
  // HELPER Agent metrics
  helper: {
    leadsCollected: number;
    leadsValidated: number;
    leadsCleaned: number;
    duplicatesRemoved: number;
    invalidEmailsRemoved: number;
    citiesProcessed: number;
    targetProgress: number; // Percentage of 2000 target
  };
  
  // GENIUS Agent metrics
  genius: {
    emailsSent: number;
    emailsOpened: number;
    emailsClicked: number;
    emailsReplied: number;
    demosBooked: number;
    bounced: number;
    unsubscribed: number;
    targetProgress: number; // Percentage of 1666 target
    openRate: number;
    clickRate: number;
    replyRate: number;
    bookingRate: number;
  };
  
  // Sequence breakdown
  sequenceStats: {
    day0Sent: number;
    day1Sent: number;
    day2Sent: number;
    day3Sent: number;
    day4Sent: number;
    day5Sent: number;
    day6Sent: number;
  };
  
  // Lead quality
  leadQuality: {
    tierA: number;
    tierB: number;
    tierC: number;
    avgScore: number;
  };
  
  // Conversion funnel
  funnel: {
    collected: number;
    validated: number;
    emailed: number;
    opened: number;
    clicked: number;
    replied: number;
    booked: number;
  };
  
  updatedAt: string;
}

interface PerformanceStore {
  daily: Record<string, DailyPerformance>;
  lastUpdated: string;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const PERFORMANCE_FILE = path.join(DATA_DIR, 'daily_performance.json');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getDefaultDailyPerformance(date: string): DailyPerformance {
  return {
    date,
    helper: {
      leadsCollected: 0,
      leadsValidated: 0,
      leadsCleaned: 0,
      duplicatesRemoved: 0,
      invalidEmailsRemoved: 0,
      citiesProcessed: 0,
      targetProgress: 0,
    },
    genius: {
      emailsSent: 0,
      emailsOpened: 0,
      emailsClicked: 0,
      emailsReplied: 0,
      demosBooked: 0,
      bounced: 0,
      unsubscribed: 0,
      targetProgress: 0,
      openRate: 0,
      clickRate: 0,
      replyRate: 0,
      bookingRate: 0,
    },
    sequenceStats: {
      day0Sent: 0,
      day1Sent: 0,
      day2Sent: 0,
      day3Sent: 0,
      day4Sent: 0,
      day5Sent: 0,
      day6Sent: 0,
    },
    leadQuality: {
      tierA: 0,
      tierB: 0,
      tierC: 0,
      avgScore: 0,
    },
    funnel: {
      collected: 0,
      validated: 0,
      emailed: 0,
      opened: 0,
      clicked: 0,
      replied: 0,
      booked: 0,
    },
    updatedAt: new Date().toISOString(),
  };
}

function loadPerformanceStore(): PerformanceStore {
  ensureDataDir();
  if (fs.existsSync(PERFORMANCE_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(PERFORMANCE_FILE, 'utf-8'));
    } catch {
      return { daily: {}, lastUpdated: new Date().toISOString() };
    }
  }
  return { daily: {}, lastUpdated: new Date().toISOString() };
}

function savePerformanceStore(store: PerformanceStore): void {
  ensureDataDir();
  store.lastUpdated = new Date().toISOString();
  const tempFile = PERFORMANCE_FILE + '.tmp';
  fs.writeFileSync(tempFile, JSON.stringify(store, null, 2));
  fs.renameSync(tempFile, PERFORMANCE_FILE);
}

function getTodayKey(): string {
  return new Date().toISOString().split('T')[0];
}

function getTodayPerformance(): DailyPerformance {
  const store = loadPerformanceStore();
  const today = getTodayKey();
  
  if (!store.daily[today]) {
    store.daily[today] = getDefaultDailyPerformance(today);
    savePerformanceStore(store);
  }
  
  return store.daily[today];
}

/**
 * Record HELPER Agent activity
 */
export function recordHelperActivity(metrics: {
  leadsCollected?: number;
  leadsValidated?: number;
  leadsCleaned?: number;
  duplicatesRemoved?: number;
  invalidEmailsRemoved?: number;
  citiesProcessed?: number;
}): DailyPerformance {
  const store = loadPerformanceStore();
  const today = getTodayKey();
  
  if (!store.daily[today]) {
    store.daily[today] = getDefaultDailyPerformance(today);
  }
  
  const perf = store.daily[today];
  
  if (metrics.leadsCollected) perf.helper.leadsCollected += metrics.leadsCollected;
  if (metrics.leadsValidated) perf.helper.leadsValidated += metrics.leadsValidated;
  if (metrics.leadsCleaned) perf.helper.leadsCleaned += metrics.leadsCleaned;
  if (metrics.duplicatesRemoved) perf.helper.duplicatesRemoved += metrics.duplicatesRemoved;
  if (metrics.invalidEmailsRemoved) perf.helper.invalidEmailsRemoved += metrics.invalidEmailsRemoved;
  if (metrics.citiesProcessed) perf.helper.citiesProcessed += metrics.citiesProcessed;
  
  // Calculate target progress (2000 leads/day)
  perf.helper.targetProgress = Math.min(100, (perf.helper.leadsCollected / 2000) * 100);
  
  // Update funnel
  perf.funnel.collected = perf.helper.leadsCollected;
  perf.funnel.validated = perf.helper.leadsValidated;
  
  perf.updatedAt = new Date().toISOString();
  savePerformanceStore(store);
  
  return perf;
}

/**
 * Record GENIUS Agent activity
 */
export function recordGeniusActivity(metrics: {
  emailsSent?: number;
  emailsOpened?: number;
  emailsClicked?: number;
  emailsReplied?: number;
  demosBooked?: number;
  bounced?: number;
  unsubscribed?: number;
  sequenceNumber?: number;
}): DailyPerformance {
  const store = loadPerformanceStore();
  const today = getTodayKey();
  
  if (!store.daily[today]) {
    store.daily[today] = getDefaultDailyPerformance(today);
  }
  
  const perf = store.daily[today];
  
  if (metrics.emailsSent) perf.genius.emailsSent += metrics.emailsSent;
  if (metrics.emailsOpened) perf.genius.emailsOpened += metrics.emailsOpened;
  if (metrics.emailsClicked) perf.genius.emailsClicked += metrics.emailsClicked;
  if (metrics.emailsReplied) perf.genius.emailsReplied += metrics.emailsReplied;
  if (metrics.demosBooked) perf.genius.demosBooked += metrics.demosBooked;
  if (metrics.bounced) perf.genius.bounced += metrics.bounced;
  if (metrics.unsubscribed) perf.genius.unsubscribed += metrics.unsubscribed;
  
  // Track sequence stats
  if (metrics.emailsSent && metrics.sequenceNumber !== undefined) {
    const seqKey = `day${metrics.sequenceNumber - 1}Sent` as keyof typeof perf.sequenceStats;
    if (perf.sequenceStats[seqKey] !== undefined) {
      perf.sequenceStats[seqKey] += metrics.emailsSent;
    }
  }
  
  // Calculate rates
  if (perf.genius.emailsSent > 0) {
    perf.genius.openRate = (perf.genius.emailsOpened / perf.genius.emailsSent) * 100;
    perf.genius.clickRate = (perf.genius.emailsClicked / perf.genius.emailsSent) * 100;
    perf.genius.replyRate = (perf.genius.emailsReplied / perf.genius.emailsSent) * 100;
    perf.genius.bookingRate = (perf.genius.demosBooked / perf.genius.emailsSent) * 100;
  }
  
  // Calculate target progress (1666 emails/day)
  perf.genius.targetProgress = Math.min(100, (perf.genius.emailsSent / 1666) * 100);
  
  // Update funnel
  perf.funnel.emailed = perf.genius.emailsSent;
  perf.funnel.opened = perf.genius.emailsOpened;
  perf.funnel.clicked = perf.genius.emailsClicked;
  perf.funnel.replied = perf.genius.emailsReplied;
  perf.funnel.booked = perf.genius.demosBooked;
  
  perf.updatedAt = new Date().toISOString();
  savePerformanceStore(store);
  
  return perf;
}

/**
 * Record lead quality metrics
 */
export function recordLeadQuality(tierA: number, tierB: number, tierC: number, avgScore: number): void {
  const store = loadPerformanceStore();
  const today = getTodayKey();
  
  if (!store.daily[today]) {
    store.daily[today] = getDefaultDailyPerformance(today);
  }
  
  const perf = store.daily[today];
  perf.leadQuality = { tierA, tierB, tierC, avgScore };
  perf.updatedAt = new Date().toISOString();
  
  savePerformanceStore(store);
}

/**
 * Get today's performance summary
 */
export function getTodayPerformanceSummary(): DailyPerformance {
  return getTodayPerformance();
}

/**
 * Get full daily report for dashboard
 */
export function getDailyReport(): {
  today: DailyPerformance;
  temperature: ReturnType<typeof getTemperatureSummary>;
  throttle: ReturnType<typeof getThrottleStatus>;
  weeklyTrend: {
    dates: string[];
    helperProgress: number[];
    geniusProgress: number[];
    openRates: number[];
  };
} {
  const store = loadPerformanceStore();
  const today = getTodayPerformance();
  const temperature = getTemperatureSummary();
  const throttle = getThrottleStatus();
  
  // Get last 7 days trend
  const dates: string[] = [];
  const helperProgress: number[] = [];
  const geniusProgress: number[] = [];
  const openRates: number[] = [];
  
  for (let i = 6; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const dateKey = date.toISOString().split('T')[0];
    dates.push(dateKey);
    
    const dayPerf = store.daily[dateKey] || getDefaultDailyPerformance(dateKey);
    helperProgress.push(dayPerf.helper.targetProgress);
    geniusProgress.push(dayPerf.genius.targetProgress);
    openRates.push(dayPerf.genius.openRate);
  }
  
  return {
    today,
    temperature,
    throttle,
    weeklyTrend: { dates, helperProgress, geniusProgress, openRates },
  };
}

/**
 * Generate performance log message
 */
export function logPerformanceSummary(): void {
  const today = getTodayPerformance();
  const tempSummary = getTemperatureSummary();
  const throttle = getThrottleStatus();
  
  console.log('\n========================================');
  console.log('📊 DAILY PERFORMANCE REPORT');
  console.log(`📅 Date: ${today.date}`);
  console.log('========================================');
  
  console.log('\n🔵 HELPER AGENT (Lead Collection):');
  console.log(`   Leads Collected: ${today.helper.leadsCollected} / 2000 (${today.helper.targetProgress.toFixed(1)}%)`);
  console.log(`   Leads Validated: ${today.helper.leadsValidated}`);
  console.log(`   Duplicates Removed: ${today.helper.duplicatesRemoved}`);
  console.log(`   Invalid Emails Removed: ${today.helper.invalidEmailsRemoved}`);
  console.log(`   Cities Processed: ${today.helper.citiesProcessed}`);
  
  console.log('\n🟢 GENIUS AGENT (Email Campaigns):');
  console.log(`   Emails Sent: ${today.genius.emailsSent} / 1666 (${today.genius.targetProgress.toFixed(1)}%)`);
  console.log(`   Open Rate: ${today.genius.openRate.toFixed(2)}%`);
  console.log(`   Click Rate: ${today.genius.clickRate.toFixed(2)}%`);
  console.log(`   Reply Rate: ${today.genius.replyRate.toFixed(2)}%`);
  console.log(`   Demo Bookings: ${today.genius.demosBooked}`);
  console.log(`   Bounced: ${today.genius.bounced}`);
  
  console.log('\n📧 7-DAY SEQUENCE BREAKDOWN:');
  console.log(`   Day 0 (Warmup): ${today.sequenceStats.day0Sent}`);
  console.log(`   Day 1 (Proof): ${today.sequenceStats.day1Sent}`);
  console.log(`   Day 2 (Fear): ${today.sequenceStats.day2Sent}`);
  console.log(`   Day 3 (Social): ${today.sequenceStats.day3Sent}`);
  console.log(`   Day 4 (Objection): ${today.sequenceStats.day4Sent}`);
  console.log(`   Day 5 (Urgency): ${today.sequenceStats.day5Sent}`);
  console.log(`   Day 6 (Final): ${today.sequenceStats.day6Sent}`);
  
  console.log('\n🌡️ LEAD TEMPERATURE:');
  console.log(`   Hot: ${tempSummary.byTemperature.hot}`);
  console.log(`   Warm: ${tempSummary.byTemperature.warm}`);
  console.log(`   Cold: ${tempSummary.byTemperature.cold}`);
  console.log(`   Dead: ${tempSummary.byTemperature.dead}`);
  console.log(`   Avg Engagement: ${tempSummary.avgEngagement}`);
  
  console.log('\n🛡️ THROTTLE STATUS:');
  console.log(`   Reputation Score: ${throttle.reputationScore}/100`);
  console.log(`   Current Batch Size: ${throttle.currentBatchSize}`);
  console.log(`   Bounce Rate: ${(throttle.bounceRate * 100).toFixed(2)}%`);
  console.log(`   Is Paused: ${throttle.isPaused ? 'YES' : 'NO'}`);
  
  console.log('\n🎯 CONVERSION FUNNEL:');
  console.log(`   Collected → Validated: ${today.funnel.collected} → ${today.funnel.validated}`);
  console.log(`   Emailed → Opened: ${today.funnel.emailed} → ${today.funnel.opened}`);
  console.log(`   Clicked → Replied: ${today.funnel.clicked} → ${today.funnel.replied}`);
  console.log(`   Booked: ${today.funnel.booked}`);
  
  console.log('\n========================================\n');
}
