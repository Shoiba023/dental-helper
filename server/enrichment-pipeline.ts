/**
 * AI Enrichment Pipeline Orchestrator for DentalMapsHelper
 * 
 * 6-Phase Pipeline:
 * Phase 1: Website Discovery
 * Phase 2: Email Extraction
 * Phase 3: AI Email Verification + Classification
 * Phase 4: Lead Scoring
 * Phase 5: Duplicate Detection
 * Phase 6: Sync to DentalLeadGenius
 */

import { storage } from "./storage";
import { syncLeadToDLG } from "./sync-service";
import { discoverWebsiteData } from "./website-discovery-service";
import { classifyEmail } from "./advanced-email-classifier";
import { verifyEmail } from "./email-ai-verifier";
import { detectFraud } from "./fraud-detector-service";
import { findDuplicateMatch, mergeLeads } from "./duplicate-detector";
import { formatPhoneE164, detectCountryCode } from "./phone-formatter";
import type { Lead, EnrichmentPhase } from "@shared/schema";
import * as fs from "fs";
import * as path from "path";

// Pipeline Configuration
const PIPELINE_CONFIG = {
  batchSize: 15,
  schedulerIntervalMs: 25 * 60 * 1000, // 25 minutes
  maxRetries: 3,
  timeoutMs: 10000,
  delayBetweenLeadsMs: 2000,
  syncConfidenceThreshold: 40,
};

// Pipeline State
interface PipelineState {
  isRunning: boolean;
  lastRunAt: string | null;
  lastRunDuration: number;
  phase1Stats: { processed: number; discovered: number };
  phase2Stats: { processed: number; emailsFound: number };
  phase3Stats: { verified: number; rejected: number };
  phase4Stats: { tierA: number; tierB: number; tierC: number };
  phase5Stats: { duplicates: number; merged: number };
  phase6Stats: { synced: number; failed: number };
  totalProcessed: number;
  totalErrors: number;
}

// Pipeline Result
export interface EnrichmentResult {
  success: boolean;
  duration: number;
  phases: {
    discovery: { processed: number; discovered: number; failed: number };
    extraction: { processed: number; emailsFound: number; phonesFound: number };
    verification: { verified: number; rejected: number; avgConfidence: number };
    scoring: { tierA: number; tierB: number; tierC: number; avgScore: number };
    dedup: { duplicates: number; merged: number; clusters: number };
    sync: { synced: number; failed: number; skipped: number };
  };
  errors: string[];
  summary: string;
}

const STATE_FILE = path.join(process.cwd(), "data", "enrichment_pipeline_state.json");

let pipelineState: PipelineState = {
  isRunning: false,
  lastRunAt: null,
  lastRunDuration: 0,
  phase1Stats: { processed: 0, discovered: 0 },
  phase2Stats: { processed: 0, emailsFound: 0 },
  phase3Stats: { verified: 0, rejected: 0 },
  phase4Stats: { tierA: 0, tierB: 0, tierC: 0 },
  phase5Stats: { duplicates: 0, merged: 0 },
  phase6Stats: { synced: 0, failed: 0 },
  totalProcessed: 0,
  totalErrors: 0,
};

let schedulerInterval: NodeJS.Timeout | null = null;
let nextScheduledRun: Date | null = null;

function log(level: 'INFO' | 'WARN' | 'ERROR', action: string, data?: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  const message = data ? JSON.stringify(data) : '';
  console.log(`[${timestamp}] [ENRICHMENT-PIPELINE] [${level}] ${action} ${message}`);
}

function loadState(): void {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = fs.readFileSync(STATE_FILE, "utf-8");
      pipelineState = { ...pipelineState, ...JSON.parse(data) };
      pipelineState.isRunning = false;
    }
  } catch (error) {
    log('WARN', 'Failed to load pipeline state');
  }
}

function saveState(): void {
  try {
    const dir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(pipelineState, null, 2));
  } catch (error) {
    log('ERROR', 'Failed to save pipeline state');
  }
}

loadState();

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Run the full 6-phase enrichment pipeline
 */
export async function runEnrichmentPipeline(limit: number = PIPELINE_CONFIG.batchSize): Promise<EnrichmentResult> {
  if (pipelineState.isRunning) {
    log('WARN', 'Pipeline already running');
    return {
      success: false,
      duration: 0,
      phases: {
        discovery: { processed: 0, discovered: 0, failed: 0 },
        extraction: { processed: 0, emailsFound: 0, phonesFound: 0 },
        verification: { verified: 0, rejected: 0, avgConfidence: 0 },
        scoring: { tierA: 0, tierB: 0, tierC: 0, avgScore: 0 },
        dedup: { duplicates: 0, merged: 0, clusters: 0 },
        sync: { synced: 0, failed: 0, skipped: 0 },
      },
      errors: ['Pipeline already running'],
      summary: 'Pipeline busy',
    };
  }

  pipelineState.isRunning = true;
  const startTime = Date.now();
  const errors: string[] = [];
  
  const result: EnrichmentResult = {
    success: true,
    duration: 0,
    phases: {
      discovery: { processed: 0, discovered: 0, failed: 0 },
      extraction: { processed: 0, emailsFound: 0, phonesFound: 0 },
      verification: { verified: 0, rejected: 0, avgConfidence: 0 },
      scoring: { tierA: 0, tierB: 0, tierC: 0, avgScore: 0 },
      dedup: { duplicates: 0, merged: 0, clusters: 0 },
      sync: { synced: 0, failed: 0, skipped: 0 },
    },
    errors: [],
    summary: '',
  };

  log('INFO', '=== STARTING 6-PHASE ENRICHMENT PIPELINE ===', { limit });

  try {
    // Get leads for processing
    const allLeads = await storage.getAllLeads();
    const eligibleLeads = allLeads
      .filter(l => l.isDuplicate !== "true")
      .filter(l => (l.emailRetryCount || 0) < PIPELINE_CONFIG.maxRetries)
      .slice(0, limit);

    log('INFO', 'PHASE-0-SELECTION', { total: allLeads.length, eligible: eligibleLeads.length });

    let totalConfidence = 0;
    let totalScore = 0;
    let scoredCount = 0;

    for (const lead of eligibleLeads) {
      try {
        const leadStartTime = Date.now();
        
        // ==========================================
        // PHASE 1: Website Discovery
        // ==========================================
        log('INFO', 'PHASE-1-DISCOVERY', { leadId: lead.id, clinicName: lead.clinicName });
        
        await storage.updateLead({ id: lead.id, enrichmentPhase: "discovery" });
        result.phases.discovery.processed++;

        if (!lead.website || lead.website.trim() === '') {
          const discovery = await discoverWebsiteData(lead);
          if (discovery.success && discovery.website) {
            result.phases.discovery.discovered++;
            await storage.updateLead({
              id: lead.id,
              website: discovery.website,
              websiteConfidence: discovery.confidence,
              websiteDiscoveryStatus: "discovered",
              contactPageUrl: discovery.contactPageUrl,
              staffPageUrl: discovery.staffPageUrl,
              whatsappLink: discovery.whatsappLink,
              hasBookingSystem: discovery.hasBookingSystem ? "true" : "false",
              officeHours: discovery.officeHours,
              lastWebsiteDiscoveryAt: new Date(),
            });
          } else {
            result.phases.discovery.failed++;
            await storage.updateLead({
              id: lead.id,
              websiteDiscoveryStatus: "failed",
              websiteRetryCount: (lead.websiteRetryCount || 0) + 1,
              lastWebsiteDiscoveryAt: new Date(),
            });
          }
        }

        await sleep(500);

        // ==========================================
        // PHASE 2: Email Extraction (via website discovery)
        // ==========================================
        log('INFO', 'PHASE-2-EXTRACTION', { leadId: lead.id });
        
        await storage.updateLead({ id: lead.id, enrichmentPhase: "extraction" });
        result.phases.extraction.processed++;

        // Get updated lead with website
        const updatedLead1 = await storage.getLead(lead.id);
        if (!updatedLead1) continue;

        // Extract phones if available from discovery
        if (updatedLead1.website) {
          const discovery = await discoverWebsiteData(updatedLead1);
          if (discovery.phones.length > 0) {
            result.phases.extraction.phonesFound += discovery.phones.length;
            
            // Format phone and detect country
            const countryCode = detectCountryCode(updatedLead1.city, updatedLead1.country);
            const formattedPhone = discovery.phones[0] ? formatPhoneE164(discovery.phones[0], countryCode) : null;
            
            await storage.updateLead({
              id: lead.id,
              phone: updatedLead1.phone || discovery.phones[0],
              phoneFormatted: formattedPhone,
              countryCode: countryCode,
            });
          }
        }

        await sleep(500);

        // ==========================================
        // PHASE 3: AI Email Verification + Classification
        // ==========================================
        log('INFO', 'PHASE-3-VERIFICATION', { leadId: lead.id });
        
        await storage.updateLead({ id: lead.id, enrichmentPhase: "verification" });

        const currentLead = await storage.getLead(lead.id);
        if (!currentLead) continue;

        if (currentLead.email && currentLead.email.trim() !== '') {
          // Basic verification
          const verification = verifyEmail(currentLead.email, currentLead);
          
          // Advanced classification
          const classification = classifyEmail(currentLead.email, currentLead);
          
          totalConfidence += classification.confidence;
          
          if (verification.isVerified) {
            result.phases.verification.verified++;
          } else {
            result.phases.verification.rejected++;
          }

          await storage.updateLead({
            id: lead.id,
            emailVerified: verification.isVerified ? "true" : "false",
            emailConfidence: verification.confidence,
            emailVerificationReason: verification.reasons.join("; "),
            aiEmailAuthScore: classification.authScore,
            aiEmailDeliverabilityScore: classification.deliverabilityScore,
            aiEmailType: classification.emailType,
            aiEmailConfidence: classification.confidence,
          });
        }

        await sleep(300);

        // ==========================================
        // PHASE 4: Lead Scoring + Fraud Detection
        // ==========================================
        log('INFO', 'PHASE-4-SCORING', { leadId: lead.id });
        
        await storage.updateLead({ id: lead.id, enrichmentPhase: "scoring" });

        const leadForScoring = await storage.getLead(lead.id);
        if (!leadForScoring) continue;

        // Fraud detection
        const fraudResult = detectFraud(leadForScoring);
        
        // Calculate AI Lead Score
        let aiScore = 50; // Base score
        
        // Website quality (+20 max)
        if (leadForScoring.website) aiScore += 10;
        if (leadForScoring.contactPageUrl) aiScore += 5;
        if (leadForScoring.hasBookingSystem === "true") aiScore += 5;
        
        // Email quality (+25 max)
        if (leadForScoring.email) aiScore += 10;
        if (leadForScoring.emailVerified === "true") aiScore += 10;
        if ((leadForScoring.aiEmailConfidence || 0) > 60) aiScore += 5;
        
        // Contact completeness (+15 max)
        if (leadForScoring.phone) aiScore += 5;
        if (leadForScoring.address) aiScore += 5;
        if (leadForScoring.contactPerson) aiScore += 5;
        
        // Rating bonus (+5 max)
        if ((leadForScoring.rating || 0) >= 4.5) aiScore += 5;
        else if ((leadForScoring.rating || 0) >= 4.0) aiScore += 3;
        
        // Fraud penalty
        aiScore -= Math.floor(fraudResult.riskScore / 5);
        
        // Clamp score
        aiScore = Math.max(0, Math.min(100, aiScore));
        totalScore += aiScore;
        scoredCount++;

        // Determine tier
        let tier: 'A' | 'B' | 'C' = 'C';
        if (aiScore >= 75) {
          tier = 'A';
          result.phases.scoring.tierA++;
        } else if (aiScore >= 50) {
          tier = 'B';
          result.phases.scoring.tierB++;
        } else {
          result.phases.scoring.tierC++;
        }

        // Generate AI notes
        const notes: string[] = [];
        if (leadForScoring.hasBookingSystem === "true") notes.push("Has online booking");
        if (leadForScoring.emailVerified === "true") notes.push("Verified email");
        if ((leadForScoring.rating || 0) >= 4.5) notes.push("High-rated clinic");
        if (fraudResult.riskScore > 25) notes.push(`Fraud risk: ${fraudResult.recommendation}`);

        await storage.updateLead({
          id: lead.id,
          score: aiScore,
          aiLeadScore: aiScore,
          aiLeadTier: tier,
          aiLeadNotes: notes.join("; ") || null,
          aiFraudRiskScore: fraudResult.riskScore,
          fraudReasons: JSON.stringify(fraudResult.reasons),
          quality: aiScore >= 70 ? "high" : aiScore >= 40 ? "medium" : "low",
        });

        await sleep(300);

        // ==========================================
        // PHASE 5: Duplicate Detection
        // ==========================================
        log('INFO', 'PHASE-5-DEDUP', { leadId: lead.id });
        
        await storage.updateLead({ id: lead.id, enrichmentPhase: "dedup" });

        const leadForDedup = await storage.getLead(lead.id);
        if (!leadForDedup) continue;

        const duplicateMatch = findDuplicateMatch(leadForDedup, allLeads);
        if (duplicateMatch && duplicateMatch.action === 'merge') {
          result.phases.dedup.duplicates++;
          
          const masterLead = allLeads.find(l => l.id === duplicateMatch.matchedLeadId);
          if (masterLead) {
            const mergedData = mergeLeads(masterLead, leadForDedup);
            await storage.updateLead({
              id: masterLead.id,
              contactPerson: mergedData.contactPerson,
              phone: mergedData.phone,
              email: mergedData.email,
              website: mergedData.website,
              address: mergedData.address,
            });
            result.phases.dedup.merged++;
          }
          
          await storage.updateLead({
            id: lead.id,
            isDuplicate: "true",
            duplicateOf: duplicateMatch.matchedLeadId,
            duplicateRootLeadId: duplicateMatch.matchedLeadId,
            duplicateClusterId: `cluster-${duplicateMatch.matchedLeadId}`,
          });
          
          continue; // Skip sync for duplicates
        }

        await sleep(300);

        // ==========================================
        // PHASE 6: Sync to DentalLeadGenius
        // ==========================================
        log('INFO', 'PHASE-6-SYNC', { leadId: lead.id });
        
        await storage.updateLead({ id: lead.id, enrichmentPhase: "sync" });

        const leadForSync = await storage.getLead(lead.id);
        if (!leadForSync) continue;

        // Only sync if confidence threshold met and not high fraud risk
        const confidence = leadForSync.aiEmailConfidence || leadForSync.emailConfidence || 0;
        const fraudRisk = leadForSync.aiFraudRiskScore || 0;
        
        if (confidence >= PIPELINE_CONFIG.syncConfidenceThreshold && fraudRisk < 50) {
          try {
            const syncResult = await syncLeadToDLG(leadForSync);
            if (syncResult.success) {
              result.phases.sync.synced++;
              await storage.updateLead({
                id: lead.id,
                syncRetryCount: 0,
                enrichmentPhase: "complete",
              });
            } else {
              result.phases.sync.failed++;
              await storage.updateLead({
                id: lead.id,
                syncRetryCount: (lead.syncRetryCount || 0) + 1,
              });
            }
          } catch (syncError: any) {
            result.phases.sync.failed++;
            errors.push(`Sync error for lead ${lead.id}: ${syncError.message}`);
          }
        } else {
          result.phases.sync.skipped++;
          log('INFO', 'SYNC-SKIPPED', { 
            leadId: lead.id, 
            confidence, 
            fraudRisk,
            reason: confidence < PIPELINE_CONFIG.syncConfidenceThreshold ? 'Low confidence' : 'High fraud risk'
          });
        }

        // Update enrichment tracking
        const leadDuration = Date.now() - leadStartTime;
        await storage.updateLead({
          id: lead.id,
          lastEnrichedAt: new Date(),
          lastEnrichmentDuration: leadDuration,
          enrichmentPhase: "complete",
        });

        // Rate limiting between leads
        await sleep(PIPELINE_CONFIG.delayBetweenLeadsMs);

      } catch (leadError: any) {
        errors.push(`Lead ${lead.id}: ${leadError.message}`);
        log('ERROR', 'LEAD-PROCESSING-ERROR', { leadId: lead.id, error: leadError.message });
      }
    }

    // Calculate averages
    if (result.phases.verification.verified + result.phases.verification.rejected > 0) {
      result.phases.verification.avgConfidence = Math.round(
        totalConfidence / (result.phases.verification.verified + result.phases.verification.rejected)
      );
    }
    if (scoredCount > 0) {
      result.phases.scoring.avgScore = Math.round(totalScore / scoredCount);
    }

    // Generate summary
    result.summary = [
      `Processed ${eligibleLeads.length} leads`,
      `Discovered ${result.phases.discovery.discovered} websites`,
      `Verified ${result.phases.verification.verified} emails`,
      `Tier A: ${result.phases.scoring.tierA}, B: ${result.phases.scoring.tierB}, C: ${result.phases.scoring.tierC}`,
      `Synced ${result.phases.sync.synced} to DentalLeadGenius`,
      errors.length > 0 ? `${errors.length} errors` : 'No errors',
    ].join(' | ');

  } catch (error: any) {
    result.success = false;
    errors.push(`Pipeline error: ${error.message}`);
    log('ERROR', 'PIPELINE-ERROR', { error: error.message });
  } finally {
    pipelineState.isRunning = false;
    result.duration = Date.now() - startTime;
    result.errors = errors;

    // Update state
    pipelineState.lastRunAt = new Date().toISOString();
    pipelineState.lastRunDuration = result.duration;
    pipelineState.phase1Stats = { processed: result.phases.discovery.processed, discovered: result.phases.discovery.discovered };
    pipelineState.phase2Stats = { processed: result.phases.extraction.processed, emailsFound: result.phases.extraction.phonesFound };
    pipelineState.phase3Stats = { verified: result.phases.verification.verified, rejected: result.phases.verification.rejected };
    pipelineState.phase4Stats = { tierA: result.phases.scoring.tierA, tierB: result.phases.scoring.tierB, tierC: result.phases.scoring.tierC };
    pipelineState.phase5Stats = { duplicates: result.phases.dedup.duplicates, merged: result.phases.dedup.merged };
    pipelineState.phase6Stats = { synced: result.phases.sync.synced, failed: result.phases.sync.failed };
    pipelineState.totalProcessed += result.phases.discovery.processed;
    pipelineState.totalErrors += errors.length;
    saveState();

    log('INFO', '=== ENRICHMENT PIPELINE COMPLETE ===', {
      duration: `${Math.round(result.duration / 1000)}s`,
      summary: result.summary,
    });
  }

  return result;
}

/**
 * Get pipeline status
 */
export function getPipelineStatus() {
  return {
    isRunning: pipelineState.isRunning,
    lastRunAt: pipelineState.lastRunAt,
    lastRunDuration: pipelineState.lastRunDuration,
    schedulerActive: schedulerInterval !== null,
    nextScheduledRun: nextScheduledRun?.toISOString() || null,
    stats: {
      phase1: pipelineState.phase1Stats,
      phase2: pipelineState.phase2Stats,
      phase3: pipelineState.phase3Stats,
      phase4: pipelineState.phase4Stats,
      phase5: pipelineState.phase5Stats,
      phase6: pipelineState.phase6Stats,
    },
    totals: {
      processed: pipelineState.totalProcessed,
      errors: pipelineState.totalErrors,
    },
  };
}

/**
 * Start enrichment scheduler
 */
export function startEnrichmentScheduler(): void {
  if (schedulerInterval) {
    log('INFO', 'Scheduler already running');
    return;
  }

  const intervalMinutes = PIPELINE_CONFIG.schedulerIntervalMs / 60000;
  log('INFO', `Starting enrichment scheduler - runs every ${intervalMinutes} minutes`);

  nextScheduledRun = new Date(Date.now() + PIPELINE_CONFIG.schedulerIntervalMs);

  schedulerInterval = setInterval(async () => {
    log('INFO', '=== SCHEDULED ENRICHMENT ===');
    nextScheduledRun = new Date(Date.now() + PIPELINE_CONFIG.schedulerIntervalMs);
    
    try {
      await runEnrichmentPipeline(PIPELINE_CONFIG.batchSize);
    } catch (error: any) {
      log('ERROR', 'Scheduled enrichment failed', { error: error.message });
    }
  }, PIPELINE_CONFIG.schedulerIntervalMs);

  // Run initial enrichment after startup
  setTimeout(async () => {
    log('INFO', 'Running initial enrichment...');
    try {
      await runEnrichmentPipeline(PIPELINE_CONFIG.batchSize);
    } catch (error: any) {
      log('ERROR', 'Initial enrichment failed', { error: error.message });
    }
  }, 10000);
}

/**
 * Stop enrichment scheduler
 */
export function stopEnrichmentScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    nextScheduledRun = null;
    log('INFO', 'Enrichment scheduler stopped');
  }
}
