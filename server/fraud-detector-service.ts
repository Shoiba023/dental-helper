/**
 * AI Fraud/Low-Quality Clinic Detector for DentalMapsHelper
 * 
 * Detects suspicious clinics:
 * - No website + no email + mismatched category
 * - Parked domains
 * - Fake directories
 * - Suspicious patterns
 */

import type { Lead } from "@shared/schema";

// Fraud detection result interface
export interface FraudDetectionResult {
  riskScore: number;       // 0-100 fraud risk score
  reasons: string[];       // Array of risk reasons
  recommendation: 'safe' | 'review' | 'reject';
}

// Suspicious patterns
const PARKED_DOMAIN_PATTERNS = [
  /godaddy\.com/i,
  /parked.*domain/i,
  /domain.*for.*sale/i,
  /buy.*this.*domain/i,
  /this.*domain.*available/i,
  /sedoparking/i,
  /hugedomains/i,
  /afternic/i,
];

const FAKE_DIRECTORY_PATTERNS = [
  /yelp\.com/i,
  /yellowpages/i,
  /manta\.com/i,
  /bbb\.org/i,
  /angieslist/i,
  /healthgrades/i,
  /zocdoc/i,
  /vitals\.com/i,
  /ratemds/i,
];

const SUSPICIOUS_CLINIC_NAMES = [
  /^test/i,
  /^demo/i,
  /^sample/i,
  /^fake/i,
  /^dummy/i,
  /lorem\s*ipsum/i,
  /^asdf/i,
  /^qwerty/i,
  /^xxx/i,
];

const SUSPICIOUS_PHONE_PATTERNS = [
  /^(555|000|123|111|999)/,
  /^(\d)\1{6,}/,  // Repeated digits
  /^0{10}/,
];

function log(level: 'INFO' | 'WARN' | 'ERROR', action: string, data: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [FRAUD-DETECTOR] [${level}] ${action}:`, JSON.stringify(data));
}

/**
 * Detect fraud/low-quality for a lead
 */
export function detectFraud(lead: Lead): FraudDetectionResult {
  const result: FraudDetectionResult = {
    riskScore: 0,
    reasons: [],
    recommendation: 'safe',
  };

  // ==========================================
  // CHECK 1: Missing Contact Information (20 points max)
  // ==========================================
  
  let missingCount = 0;
  if (!lead.website || lead.website.trim() === '') {
    missingCount++;
    result.reasons.push('No website');
  }
  if (!lead.email || lead.email.trim() === '') {
    missingCount++;
    result.reasons.push('No email');
  }
  if (!lead.phone || lead.phone.trim() === '') {
    missingCount++;
    result.reasons.push('No phone');
  }
  
  if (missingCount >= 3) {
    result.riskScore += 20;
    result.reasons.push('Missing all contact information');
  } else if (missingCount >= 2) {
    result.riskScore += 10;
  }

  // ==========================================
  // CHECK 2: Suspicious Clinic Name (15 points)
  // ==========================================
  
  if (SUSPICIOUS_CLINIC_NAMES.some(p => p.test(lead.clinicName))) {
    result.riskScore += 15;
    result.reasons.push('Suspicious clinic name pattern');
  }

  // ==========================================
  // CHECK 3: Parked/Fake Website (25 points)
  // ==========================================
  
  if (lead.website) {
    // Check for parked domains
    if (PARKED_DOMAIN_PATTERNS.some(p => p.test(lead.website || ''))) {
      result.riskScore += 25;
      result.reasons.push('Parked domain detected');
    }
    
    // Check for directory listings instead of real website
    if (FAKE_DIRECTORY_PATTERNS.some(p => p.test(lead.website || ''))) {
      result.riskScore += 15;
      result.reasons.push('Directory listing instead of clinic website');
    }
  }

  // ==========================================
  // CHECK 4: Suspicious Phone Number (10 points)
  // ==========================================
  
  if (lead.phone) {
    const phoneDigits = lead.phone.replace(/\D/g, '');
    if (SUSPICIOUS_PHONE_PATTERNS.some(p => p.test(phoneDigits))) {
      result.riskScore += 10;
      result.reasons.push('Suspicious phone number pattern');
    }
    
    // Too short or too long
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      result.riskScore += 5;
      result.reasons.push('Invalid phone number length');
    }
  }

  // ==========================================
  // CHECK 5: Low Rating (5 points)
  // ==========================================
  
  if (lead.rating !== null && lead.rating !== undefined && lead.rating < 2.0) {
    result.riskScore += 5;
    result.reasons.push('Very low rating');
  }

  // ==========================================
  // CHECK 6: Inconsistent Location Data (10 points)
  // ==========================================
  
  if (!lead.address && !lead.city) {
    result.riskScore += 10;
    result.reasons.push('Missing address and city');
  }

  // ==========================================
  // CHECK 7: No Google Maps URL or Invalid (10 points)
  // ==========================================
  
  if (!lead.googleMapsUrl || !lead.googleMapsUrl.includes('google')) {
    result.riskScore += 10;
    result.reasons.push('Invalid or missing Google Maps URL');
  }

  // ==========================================
  // CHECK 8: Email-Website Mismatch (5 points)
  // ==========================================
  
  if (lead.email && lead.website) {
    const emailDomain = lead.email.split('@')[1];
    const websiteDomain = extractDomain(lead.website);
    
    if (emailDomain && websiteDomain && !emailDomain.includes(websiteDomain.replace('www.', ''))) {
      // Check if it's a personal email (less suspicious)
      const personalDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
      if (!personalDomains.includes(emailDomain)) {
        result.riskScore += 5;
        result.reasons.push('Email domain does not match website');
      }
    }
  }

  // ==========================================
  // FINAL SCORING AND RECOMMENDATION
  // ==========================================
  
  result.riskScore = Math.min(100, result.riskScore);
  
  if (result.riskScore >= 50) {
    result.recommendation = 'reject';
  } else if (result.riskScore >= 25) {
    result.recommendation = 'review';
  } else {
    result.recommendation = 'safe';
  }

  if (result.riskScore > 0) {
    log('INFO', 'FRAUD-DETECTED', {
      leadId: lead.id,
      clinicName: lead.clinicName,
      riskScore: result.riskScore,
      recommendation: result.recommendation,
      reasons: result.reasons,
    });
  }

  return result;
}

// Helper: Extract domain from URL
function extractDomain(url: string): string | null {
  try {
    const normalized = url.startsWith('http') ? url : `https://${url}`;
    const parsed = new URL(normalized);
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Batch detect fraud for multiple leads
 */
export function detectFraudBatch(leads: Lead[]): Map<number, FraudDetectionResult> {
  const results = new Map<number, FraudDetectionResult>();
  
  let safe = 0, review = 0, reject = 0;
  
  for (const lead of leads) {
    const result = detectFraud(lead);
    results.set(lead.id, result);
    
    if (result.recommendation === 'safe') safe++;
    else if (result.recommendation === 'review') review++;
    else reject++;
  }
  
  log('INFO', 'BATCH-FRAUD-DETECTION', {
    total: leads.length,
    safe,
    review,
    reject,
  });
  
  return results;
}
