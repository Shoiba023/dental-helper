import type { Lead } from "@shared/schema";

const LOG_PREFIX = "[EMAIL-AI-VERIFIER]";

function log(level: string, message: string, data?: any) {
  const timestamp = new Date().toISOString();
  const logData = data ? ` ${JSON.stringify(data)}` : '';
  console.log(`[${timestamp}] ${LOG_PREFIX} [${level}] ${message}${logData}`);
}

export interface VerificationResult {
  isVerified: boolean;
  confidence: number; // 0-100
  reasons: string[];
  category: 'verified' | 'rejected' | 'needs_review';
}

// Personal/free email domains to reject
const PERSONAL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'aol.com',
  'icloud.com', 'mail.com', 'protonmail.com', 'zoho.com', 'yandex.com',
  'live.com', 'msn.com', 'me.com', 'qq.com', '163.com', 'gmx.com',
  'fastmail.com', 'tutanota.com', 'hey.com', 'pm.me', 'mailfence.com'
]);

// Spammy/suspicious patterns
const SPAM_PATTERNS = [
  /^(test|demo|fake|spam|noreply|no-reply|donotreply|bounce)@/i,
  /^(admin|root|postmaster|webmaster|hostmaster|mailer-daemon)@/i,
  /^[0-9]+@/,  // Starts with numbers only
  /\.{2,}/,    // Multiple dots
  /@.*\.(xyz|top|loan|work|click|link|space|online|site|website|tech|store|shop)$/i,
];

// Non-clinic organization patterns
const NON_CLINIC_PATTERNS = [
  /school|college|university|edu\./i,
  /church|temple|mosque|synagogue/i,
  /marketing|agency|seo|advertising|media/i,
  /government|gov\./i,
  /insurance|legal|law|attorney/i,
];

// Good clinic email patterns
const CLINIC_EMAIL_PATTERNS = [
  /^(info|office|contact|hello|reception|appointments?|booking|admin|frontdesk|front\.?desk|team|smile|care)@/i,
  /^dr\.?[a-z]+@/i,  // Dr. name pattern
  /dental|dentist|orthodont|oral|smile|tooth|teeth/i,
];

// Extract domain from email
function getEmailDomain(email: string): string {
  const parts = email.toLowerCase().split('@');
  return parts.length === 2 ? parts[1] : '';
}

// Extract domain from website URL
function getWebsiteDomain(website: string): string {
  try {
    const url = new URL(website.startsWith('http') ? website : `https://${website}`);
    return url.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

// Normalize clinic name for comparison
function normalizeClinicName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/(dental|dentistry|clinic|center|centre|office|care|group|associates|dds|dmd|pc|llc|inc)/g, '');
}

// Check if email domain matches clinic name
function emailMatchesClinicName(email: string, clinicName: string): boolean {
  const emailDomain = getEmailDomain(email).split('.')[0]; // Get domain without TLD
  const normalizedClinic = normalizeClinicName(clinicName);
  const normalizedDomain = emailDomain.replace(/[^a-z0-9]/g, '');
  
  if (normalizedDomain.length < 3 || normalizedClinic.length < 3) return false;
  
  return normalizedClinic.includes(normalizedDomain) || 
         normalizedDomain.includes(normalizedClinic) ||
         normalizedClinic.substring(0, 5) === normalizedDomain.substring(0, 5);
}

// Main verification function
export function verifyEmail(email: string, lead: Partial<Lead>): VerificationResult {
  const reasons: string[] = [];
  let score = 50; // Start at neutral
  
  if (!email || email.trim() === '') {
    return {
      isVerified: false,
      confidence: 0,
      reasons: ['No email provided'],
      category: 'rejected'
    };
  }
  
  const emailLower = email.toLowerCase().trim();
  const emailDomain = getEmailDomain(emailLower);
  const websiteDomain = lead.website ? getWebsiteDomain(lead.website) : '';
  
  // Check 1: Personal email domains
  if (PERSONAL_DOMAINS.has(emailDomain)) {
    // Check if website also uses same email publicly (exception case)
    if (websiteDomain && websiteDomain !== emailDomain) {
      score -= 30;
      reasons.push('Personal email domain (gmail, yahoo, etc.)');
      log('INFO', 'EMAIL-REJECTED: Personal domain', { email, emailDomain });
    } else {
      score -= 15;
      reasons.push('Personal email domain but may be legitimate small practice');
    }
  }
  
  // Check 2: Spam patterns
  for (const pattern of SPAM_PATTERNS) {
    if (pattern.test(emailLower)) {
      score -= 40;
      reasons.push('Suspicious/spam email pattern detected');
      log('INFO', 'EMAIL-REJECTED: Spam pattern', { email, pattern: pattern.toString() });
      break;
    }
  }
  
  // Check 3: Non-clinic organizations
  for (const pattern of NON_CLINIC_PATTERNS) {
    if (pattern.test(emailLower) || (lead.clinicName && pattern.test(lead.clinicName))) {
      score -= 25;
      reasons.push('Appears to be non-clinic organization');
      break;
    }
  }
  
  // Check 4: Domain matches website (STRONG positive signal)
  if (websiteDomain && emailDomain) {
    const websiteRoot = websiteDomain.split('.').slice(-2).join('.');
    const emailRoot = emailDomain.split('.').slice(-2).join('.');
    
    if (websiteRoot === emailRoot) {
      score += 35;
      reasons.push('Email domain matches website domain');
      log('INFO', 'EMAIL-VERIFIED: Domain match', { email, websiteDomain });
    }
  }
  
  // Check 5: Email matches clinic name
  if (lead.clinicName && emailMatchesClinicName(emailLower, lead.clinicName)) {
    score += 25;
    reasons.push('Email domain matches clinic name');
  }
  
  // Check 6: Good clinic email pattern
  for (const pattern of CLINIC_EMAIL_PATTERNS) {
    if (pattern.test(emailLower)) {
      score += 20;
      reasons.push('Uses standard clinic email pattern (info@, office@, etc.)');
      break;
    }
  }
  
  // Check 7: Has dental-related terms in domain
  if (/dental|dentist|smile|tooth|teeth|oral|ortho/i.test(emailDomain)) {
    score += 15;
    reasons.push('Email domain contains dental-related terms');
  }
  
  // Check 8: Rating boost (high-rated clinics more likely to have legitimate emails)
  if (lead.rating && lead.rating >= 4.0) {
    score += 5;
    reasons.push('Clinic has good rating (4.0+)');
  }
  
  // Normalize score to 0-100
  score = Math.max(0, Math.min(100, score));
  
  // Determine category
  let category: 'verified' | 'rejected' | 'needs_review';
  let isVerified: boolean;
  
  if (score >= 70) {
    category = 'verified';
    isVerified = true;
    log('INFO', 'EMAIL-VERIFIED', { email, score, reasons });
  } else if (score >= 40) {
    category = 'needs_review';
    isVerified = false;
    log('INFO', 'EMAIL-NEEDS-REVIEW', { email, score, reasons });
  } else {
    category = 'rejected';
    isVerified = false;
    log('INFO', 'EMAIL-REJECTED', { email, score, reasons });
  }
  
  return {
    isVerified,
    confidence: score,
    reasons,
    category
  };
}

// Batch verification for multiple leads
export function verifyEmailBatch(leads: Lead[]): Map<number, VerificationResult> {
  const results = new Map<number, VerificationResult>();
  
  for (const lead of leads) {
    if (lead.email) {
      results.set(lead.id, verifyEmail(lead.email, lead));
    }
  }
  
  log('INFO', `Batch verification complete: ${results.size} emails processed`);
  return results;
}

// Re-verify all leads with emails (for cleanup)
export async function reVerifyAllEmails(
  getLeads: () => Lead[],
  updateLead: (id: number, data: Partial<Lead>) => void
): Promise<{ verified: number; rejected: number; needsReview: number }> {
  const leads = getLeads().filter(l => l.email && l.email.trim() !== '');
  let verified = 0, rejected = 0, needsReview = 0;
  
  for (const lead of leads) {
    const result = verifyEmail(lead.email!, lead);
    
    updateLead(lead.id, {
      emailVerified: result.isVerified ? 'true' : 'false',
      emailConfidence: result.confidence,
      emailVerificationReason: result.reasons.join('; ')
    });
    
    if (result.category === 'verified') verified++;
    else if (result.category === 'rejected') rejected++;
    else needsReview++;
  }
  
  log('INFO', 'Re-verification complete', { verified, rejected, needsReview });
  return { verified, rejected, needsReview };
}
