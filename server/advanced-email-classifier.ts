/**
 * Advanced AI Email Classifier for DentalMapsHelper
 * 
 * LLM-style deterministic classifier that scores emails on:
 * - Authenticity (is this a real business email?)
 * - Deliverability (will this email reach someone?)
 * - Department classification (front_desk, info, billing, marketing, dentist, other)
 */

import type { Lead, AIEmailType } from "@shared/schema";

// Classification result interface
export interface EmailClassification {
  authScore: number;           // 0-100 authenticity score
  deliverabilityScore: number; // 0-100 deliverability score
  emailType: AIEmailType;      // Department classification
  confidence: number;          // 0-100 classification confidence
  reasons: string[];           // Why this classification was made
}

// Email prefix patterns for department classification
const EMAIL_TYPE_PATTERNS: Record<AIEmailType, RegExp[]> = {
  front_desk: [
    /^(reception|frontdesk|front\.desk|appointments?|booking|schedule)/i,
  ],
  info: [
    /^(info|information|contact|hello|hi|general|inquir)/i,
  ],
  billing: [
    /^(billing|accounts?|payment|invoice|finance|accounting)/i,
  ],
  marketing: [
    /^(marketing|promo|newsletter|news|updates?|offers?)/i,
  ],
  dentist: [
    /^(dr\.|doctor|dds|dmd|dentist)/i,
    /^[a-z]+\.[a-z]+$/i, // firstname.lastname pattern
  ],
  other: [],
  unknown: [],
};

// Spam trap and low-quality patterns
const SPAM_TRAP_PATTERNS = [
  /noreply|no-reply|donotreply|do-not-reply/i,
  /bounce|mailer-daemon|postmaster/i,
  /unsubscribe|optout|opt-out/i,
  /abuse|spam|junk/i,
  /test@|demo@|sample@/i,
  /@(example|test|localhost)\./i,
  /^(asdf|qwerty|admin123|test123)/i,
];

// Known disposable email domains
const DISPOSABLE_DOMAINS = new Set([
  'tempmail.com', 'throwaway.com', 'guerrillamail.com', 'mailinator.com',
  '10minutemail.com', 'yopmail.com', 'trashmail.com', 'fakeinbox.com',
  'sharklasers.com', 'maildrop.cc', 'getairmail.com', 'getnada.com',
]);

// High-quality business domains
const TRUSTED_DOMAINS = new Set([
  'gmail.com', 'outlook.com', 'yahoo.com', 'hotmail.com', 'icloud.com',
  'protonmail.com', 'zoho.com', 'aol.com', 'live.com', 'msn.com',
]);

// Dental industry keywords that boost authenticity
const DENTAL_KEYWORDS = [
  'dental', 'dentist', 'dentistry', 'orthodont', 'oral', 'tooth', 'teeth',
  'smile', 'hygien', 'periodon', 'endodont', 'prosthodont', 'implant',
  'crown', 'veneer', 'whitening', 'braces', 'invisalign',
];

function log(level: 'INFO' | 'WARN' | 'ERROR', action: string, data: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [EMAIL-CLASSIFIER] [${level}] ${action}:`, JSON.stringify(data));
}

/**
 * Classify an email address with AI-powered scoring
 */
export function classifyEmail(email: string, lead: Lead): EmailClassification {
  const result: EmailClassification = {
    authScore: 50,
    deliverabilityScore: 50,
    emailType: 'unknown',
    confidence: 0,
    reasons: [],
  };

  if (!email || typeof email !== 'string') {
    result.authScore = 0;
    result.deliverabilityScore = 0;
    result.reasons.push('No email provided');
    return result;
  }

  const [localPart, domain] = email.toLowerCase().split('@');
  if (!localPart || !domain) {
    result.authScore = 0;
    result.deliverabilityScore = 0;
    result.reasons.push('Invalid email format');
    return result;
  }

  // ==========================================
  // STEP 1: Authenticity Scoring
  // ==========================================
  
  // Check for spam traps
  const isSpamTrap = SPAM_TRAP_PATTERNS.some(p => p.test(email));
  if (isSpamTrap) {
    result.authScore -= 40;
    result.reasons.push('Spam trap pattern detected');
  }

  // Check for disposable domains
  if (DISPOSABLE_DOMAINS.has(domain)) {
    result.authScore -= 50;
    result.deliverabilityScore -= 30;
    result.reasons.push('Disposable email domain');
  }

  // Check if domain matches website
  if (lead.website) {
    const websiteDomain = extractDomain(lead.website);
    if (websiteDomain && domain.includes(websiteDomain.replace('www.', ''))) {
      result.authScore += 30;
      result.reasons.push('Email domain matches website');
    } else if (websiteDomain) {
      result.authScore -= 10;
      result.reasons.push('Email domain differs from website');
    }
  }

  // Check for dental industry keywords in domain
  const hasDentalKeyword = DENTAL_KEYWORDS.some(kw => domain.includes(kw));
  if (hasDentalKeyword) {
    result.authScore += 15;
    result.reasons.push('Dental industry keyword in domain');
  }

  // Check clinic name match
  if (lead.clinicName) {
    const clinicNormalized = normalizeText(lead.clinicName);
    const domainNormalized = normalizeText(domain.split('.')[0]);
    const similarity = calculateSimilarity(clinicNormalized, domainNormalized);
    if (similarity > 60) {
      result.authScore += 20;
      result.reasons.push(`Clinic name matches domain (${Math.round(similarity)}% similar)`);
    }
  }

  // ==========================================
  // STEP 2: Deliverability Scoring
  // ==========================================

  // Check domain structure
  const domainParts = domain.split('.');
  if (domainParts.length >= 2) {
    result.deliverabilityScore += 10;
  }

  // Check for MX-capable TLD
  const tld = domainParts[domainParts.length - 1];
  const validTLDs = new Set(['com', 'net', 'org', 'ca', 'us', 'uk', 'au', 'io', 'co', 'dental', 'health']);
  if (validTLDs.has(tld)) {
    result.deliverabilityScore += 15;
    result.reasons.push('Valid business TLD');
  }

  // Known good domains boost
  if (TRUSTED_DOMAINS.has(domain)) {
    result.deliverabilityScore += 20;
    result.reasons.push('Trusted email provider');
  }

  // Check for common deliverability issues
  if (localPart.length > 64) {
    result.deliverabilityScore -= 20;
    result.reasons.push('Local part too long');
  }

  if (/[^a-z0-9._%+-]/i.test(localPart)) {
    result.deliverabilityScore -= 10;
    result.reasons.push('Unusual characters in local part');
  }

  // ==========================================
  // STEP 3: Department Classification
  // ==========================================

  let typeMatch: AIEmailType = 'unknown';
  let typeConfidence = 0;

  for (const [type, patterns] of Object.entries(EMAIL_TYPE_PATTERNS) as [AIEmailType, RegExp[]][]) {
    if (type === 'other' || type === 'unknown') continue;
    
    for (const pattern of patterns) {
      if (pattern.test(localPart)) {
        typeMatch = type;
        typeConfidence = 85;
        result.reasons.push(`Email prefix matches ${type} pattern`);
        break;
      }
    }
    if (typeMatch !== 'unknown') break;
  }

  // If no pattern match, try heuristics
  if (typeMatch === 'unknown') {
    if (localPart.includes('.') && !localPart.startsWith('info')) {
      typeMatch = 'dentist';
      typeConfidence = 60;
      result.reasons.push('Personal name format (firstname.lastname)');
    } else if (localPart.length <= 4) {
      typeMatch = 'other';
      typeConfidence = 40;
      result.reasons.push('Short local part, unclear purpose');
    } else {
      typeMatch = 'info';
      typeConfidence = 50;
      result.reasons.push('Default classification as general info');
    }
  }

  result.emailType = typeMatch;

  // ==========================================
  // STEP 4: Calculate Final Confidence
  // ==========================================

  // Clamp scores to 0-100
  result.authScore = Math.max(0, Math.min(100, result.authScore));
  result.deliverabilityScore = Math.max(0, Math.min(100, result.deliverabilityScore));

  // Calculate overall confidence based on scores and type confidence
  result.confidence = Math.round(
    (result.authScore * 0.3 + result.deliverabilityScore * 0.3 + typeConfidence * 0.4)
  );

  log('INFO', 'EMAIL-CLASSIFIED', {
    email: email.substring(0, 3) + '***@' + domain,
    authScore: result.authScore,
    deliverabilityScore: result.deliverabilityScore,
    emailType: result.emailType,
    confidence: result.confidence,
  });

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

// Helper: Normalize text for comparison
function normalizeText(text: string): string {
  return text.toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/(dental|dentistry|clinic|center|centre|office|care|dds|dmd)/g, '');
}

// Helper: Calculate string similarity (Dice coefficient)
function calculateSimilarity(str1: string, str2: string): number {
  if (!str1 || !str2) return 0;
  if (str1 === str2) return 100;
  
  const bigrams1 = getBigrams(str1);
  const bigrams2 = getBigrams(str2);
  
  let matches = 0;
  Array.from(bigrams1).forEach(bigram => {
    if (bigrams2.has(bigram)) matches++;
  });
  
  return (2 * matches / (bigrams1.size + bigrams2.size)) * 100;
}

function getBigrams(str: string): Set<string> {
  const bigrams = new Set<string>();
  for (let i = 0; i < str.length - 1; i++) {
    bigrams.add(str.substring(i, i + 2));
  }
  return bigrams;
}

/**
 * Batch classify multiple emails
 */
export function classifyEmails(leads: Lead[]): Map<number, EmailClassification> {
  const results = new Map<number, EmailClassification>();
  
  for (const lead of leads) {
    if (lead.email) {
      results.set(lead.id, classifyEmail(lead.email, lead));
    }
  }
  
  log('INFO', 'BATCH-CLASSIFICATION', {
    totalLeads: leads.length,
    classified: results.size,
  });
  
  return results;
}
