import { storage } from "./storage";
import type { Lead } from "@shared/schema";

export interface AnalyticsSummary {
  timestamp: string;
  leads: {
    total: number;
    withEmail: number;
    withPhone: number;
    withWebsite: number;
    verifiedEmails: number;
    duplicatesRemoved: number;
  };
  quality: {
    tierA: number;
    tierB: number;
    tierC: number;
    avgLeadScore: number;
    avgEmailConfidence: number;
  };
  sync: {
    synced: number;
    pending: number;
    failed: number;
    syncRate: number;
  };
  fraud: {
    highRisk: number;
    mediumRisk: number;
    lowRisk: number;
    trusted: number;
  };
  enrichment: {
    complete: number;
    inProgress: number;
    pending: number;
    avgEnrichmentTime: number;
  };
  demos: {
    booked: number;
    completed: number;
    pending: number;
    showRate: number;
  };
  campaigns: {
    active: number;
    sent: number;
    opened: number;
    clicked: number;
    openRate: number;
    clickRate: number;
  };
  abTesting: {
    variantA: {
      name: string;
      views: number;
      conversions: number;
      conversionRate: number;
    };
    variantB: {
      name: string;
      views: number;
      conversions: number;
      conversionRate: number;
    };
    winner: string | null;
    confidence: number;
  };
  cities: {
    name: string;
    leadCount: number;
    verifiedEmails: number;
    avgScore: number;
  }[];
}

export interface TimeseriesDataPoint {
  date: string;
  leads: number;
  emails: number;
  verified: number;
  demos: number;
  synced: number;
}

export interface AnalyticsTimeseries {
  timestamp: string;
  period: "daily" | "weekly" | "monthly";
  data: TimeseriesDataPoint[];
}

function calculateFraudLevel(score: number): "high" | "medium" | "low" | "trusted" {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  if (score >= 20) return "low";
  return "trusted";
}

function getLeadTier(lead: Lead): "A" | "B" | "C" {
  if (lead.aiLeadTier === "A" || lead.aiLeadTier === "B" || lead.aiLeadTier === "C") {
    return lead.aiLeadTier;
  }
  const score = lead.aiLeadScore || lead.score || 0;
  if (score >= 70) return "A";
  if (score >= 40) return "B";
  return "C";
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  const leads = await storage.getAllLeads();
  
  const withEmail = leads.filter(l => l.email && l.email.trim().length > 0).length;
  const withPhone = leads.filter(l => l.phone && l.phone.trim().length > 0).length;
  const withWebsite = leads.filter(l => l.website && l.website.trim().length > 0).length;
  const verifiedEmails = leads.filter(l => l.emailVerified === "true").length;
  const duplicates = leads.filter(l => l.isDuplicate === "true").length;
  
  const tierA = leads.filter(l => getLeadTier(l) === "A").length;
  const tierB = leads.filter(l => getLeadTier(l) === "B").length;
  const tierC = leads.filter(l => getLeadTier(l) === "C").length;
  
  const avgLeadScore = leads.length > 0 
    ? Math.round(leads.reduce((sum, l) => sum + (l.aiLeadScore || l.score || 0), 0) / leads.length)
    : 0;
  
  const avgEmailConfidence = leads.length > 0
    ? Math.round(leads.reduce((sum, l) => sum + (l.emailConfidence || 0), 0) / leads.length)
    : 0;
  
  const synced = leads.filter(l => l.syncStatus === "synced").length;
  const pending = leads.filter(l => l.syncStatus === "pending").length;
  const failed = leads.filter(l => l.syncStatus === "failed").length;
  const syncRate = leads.length > 0 ? Math.round((synced / leads.length) * 100) : 0;
  
  const highRisk = leads.filter(l => calculateFraudLevel(l.aiFraudRiskScore || 0) === "high").length;
  const mediumRisk = leads.filter(l => calculateFraudLevel(l.aiFraudRiskScore || 0) === "medium").length;
  const lowRisk = leads.filter(l => calculateFraudLevel(l.aiFraudRiskScore || 0) === "low").length;
  const trusted = leads.filter(l => calculateFraudLevel(l.aiFraudRiskScore || 0) === "trusted").length;
  
  const enrichmentComplete = leads.filter(l => l.enrichmentPhase === "complete").length;
  const enrichmentInProgress = leads.filter(l => 
    l.enrichmentPhase && !["pending", "complete"].includes(l.enrichmentPhase)
  ).length;
  const enrichmentPending = leads.filter(l => !l.enrichmentPhase || l.enrichmentPhase === "pending").length;
  
  const avgEnrichmentTime = leads.filter(l => l.lastEnrichmentDuration).length > 0
    ? Math.round(leads.filter(l => l.lastEnrichmentDuration)
        .reduce((sum, l) => sum + (l.lastEnrichmentDuration || 0), 0) / 
        leads.filter(l => l.lastEnrichmentDuration).length)
    : 0;
  
  const cityMap = new Map<string, { count: number; verified: number; scores: number[] }>();
  leads.forEach(lead => {
    const city = lead.city || "Unknown";
    const existing = cityMap.get(city) || { count: 0, verified: 0, scores: [] };
    existing.count++;
    if (lead.emailVerified === "true") existing.verified++;
    existing.scores.push(lead.aiLeadScore || lead.score || 0);
    cityMap.set(city, existing);
  });
  
  const cities = Array.from(cityMap.entries())
    .map(([name, data]) => ({
      name,
      leadCount: data.count,
      verifiedEmails: data.verified,
      avgScore: Math.round(data.scores.reduce((a, b) => a + b, 0) / data.scores.length),
    }))
    .sort((a, b) => b.leadCount - a.leadCount)
    .slice(0, 10);
  
  return {
    timestamp: new Date().toISOString(),
    leads: {
      total: leads.length,
      withEmail,
      withPhone,
      withWebsite,
      verifiedEmails,
      duplicatesRemoved: duplicates,
    },
    quality: {
      tierA,
      tierB,
      tierC,
      avgLeadScore,
      avgEmailConfidence,
    },
    sync: {
      synced,
      pending,
      failed,
      syncRate,
    },
    fraud: {
      highRisk,
      mediumRisk,
      lowRisk,
      trusted,
    },
    enrichment: {
      complete: enrichmentComplete,
      inProgress: enrichmentInProgress,
      pending: enrichmentPending,
      avgEnrichmentTime,
    },
    demos: {
      booked: 0,
      completed: 0,
      pending: 0,
      showRate: 0,
    },
    campaigns: {
      active: 0,
      sent: 0,
      opened: 0,
      clicked: 0,
      openRate: 0,
      clickRate: 0,
    },
    abTesting: {
      variantA: {
        name: "24/7 AI Receptionist",
        views: 0,
        conversions: 0,
        conversionRate: 0,
      },
      variantB: {
        name: "Never Miss Another Call",
        views: 0,
        conversions: 0,
        conversionRate: 0,
      },
      winner: null,
      confidence: 0,
    },
    cities,
  };
}

export async function getAnalyticsTimeseries(
  period: "daily" | "weekly" | "monthly" = "daily",
  days: number = 30
): Promise<AnalyticsTimeseries> {
  const leads = await storage.getAllLeads();
  const now = new Date();
  const startDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  
  const dataMap = new Map<string, TimeseriesDataPoint>();
  
  for (let i = 0; i < days; i++) {
    const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
    const dateStr = date.toISOString().split("T")[0];
    dataMap.set(dateStr, {
      date: dateStr,
      leads: 0,
      emails: 0,
      verified: 0,
      demos: 0,
      synced: 0,
    });
  }
  
  leads.forEach(lead => {
    if (!lead.createdAt) return;
    const leadDate = new Date(lead.createdAt);
    if (leadDate < startDate) return;
    
    const dateStr = leadDate.toISOString().split("T")[0];
    const existing = dataMap.get(dateStr);
    if (existing) {
      existing.leads++;
      if (lead.email) existing.emails++;
      if (lead.emailVerified === "true") existing.verified++;
      if (lead.syncStatus === "synced") existing.synced++;
    }
  });
  
  const data = Array.from(dataMap.values()).sort((a, b) => 
    new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  
  if (period === "weekly") {
    const weeklyData: TimeseriesDataPoint[] = [];
    for (let i = 0; i < data.length; i += 7) {
      const week = data.slice(i, i + 7);
      if (week.length > 0) {
        weeklyData.push({
          date: week[0].date,
          leads: week.reduce((s, d) => s + d.leads, 0),
          emails: week.reduce((s, d) => s + d.emails, 0),
          verified: week.reduce((s, d) => s + d.verified, 0),
          demos: week.reduce((s, d) => s + d.demos, 0),
          synced: week.reduce((s, d) => s + d.synced, 0),
        });
      }
    }
    return { timestamp: new Date().toISOString(), period, data: weeklyData };
  }
  
  return { timestamp: new Date().toISOString(), period, data };
}

export async function getLeadsByCity(): Promise<{ city: string; count: number; percentage: number }[]> {
  const leads = await storage.getAllLeads();
  const cityMap = new Map<string, number>();
  
  leads.forEach(lead => {
    const city = lead.city || "Unknown";
    cityMap.set(city, (cityMap.get(city) || 0) + 1);
  });
  
  const total = leads.length;
  return Array.from(cityMap.entries())
    .map(([city, count]) => ({
      city,
      count,
      percentage: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count);
}

export async function getConversionFunnel(): Promise<{
  stage: string;
  count: number;
  percentage: number;
  dropoff: number;
}[]> {
  const leads = await storage.getAllLeads();
  const total = leads.length;
  
  const withWebsite = leads.filter(l => l.website).length;
  const withEmail = leads.filter(l => l.email).length;
  const verifiedEmail = leads.filter(l => l.emailVerified === "true").length;
  const tierAOrB = leads.filter(l => getLeadTier(l) === "A" || getLeadTier(l) === "B").length;
  const synced = leads.filter(l => l.syncStatus === "synced").length;
  
  const stages = [
    { stage: "Total Leads Collected", count: total },
    { stage: "Has Website", count: withWebsite },
    { stage: "Email Extracted", count: withEmail },
    { stage: "Email Verified", count: verifiedEmail },
    { stage: "High Quality (A/B)", count: tierAOrB },
    { stage: "Synced to DLG", count: synced },
  ];
  
  return stages.map((s, i) => ({
    ...s,
    percentage: total > 0 ? Math.round((s.count / total) * 100) : 0,
    dropoff: i > 0 && stages[i-1].count > 0 
      ? Math.round(((stages[i-1].count - s.count) / stages[i-1].count) * 100)
      : 0,
  }));
}

function log(level: "info" | "warn" | "error", message: string, data?: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [ANALYTICS] [${level.toUpperCase()}]`;
  const dataStr = data ? ` ${JSON.stringify(data)}` : "";
  console.log(`${prefix} ${message}${dataStr}`);
}

export { log as logAnalytics };
