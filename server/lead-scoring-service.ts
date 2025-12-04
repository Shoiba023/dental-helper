import type { Lead, QualityTier } from "@shared/schema";

const LOG_PREFIX = "[LEAD-SCORING]";

function log(level: string, message: string, data?: any) {
  const timestamp = new Date().toISOString();
  const logData = data ? ` ${JSON.stringify(data)}` : '';
  console.log(`[${timestamp}] ${LOG_PREFIX} [${level}] ${message}${logData}`);
}

export interface ScoringResult {
  score: number; // 0-100
  quality: QualityTier;
  breakdown: {
    category: string;
    points: number;
    reason: string;
  }[];
}

export function scoreLead(lead: Lead): ScoringResult {
  const breakdown: ScoringResult['breakdown'] = [];
  let score = 0;
  
  // +10: Website exists
  if (lead.website && lead.website.trim() !== '') {
    score += 10;
    breakdown.push({ category: 'website', points: 10, reason: 'Has website URL' });
  }
  
  // +20: Email verified
  if (lead.emailVerified === 'true') {
    score += 20;
    breakdown.push({ category: 'email_verified', points: 20, reason: 'Email is AI-verified' });
  } else if (lead.email && lead.email.trim() !== '') {
    // Has email but not verified
    score += 5;
    breakdown.push({ category: 'email_exists', points: 5, reason: 'Has email (unverified)' });
  }
  
  // +10: Generic clinic email (info@, office@, contact@)
  if (lead.email && /^(info|office|contact|reception|hello|admin|appointments?)@/i.test(lead.email)) {
    score += 10;
    breakdown.push({ category: 'generic_email', points: 10, reason: 'Uses professional generic email pattern' });
  }
  
  // +20: Domain matches clinic name
  if (lead.email && lead.website) {
    const emailDomain = lead.email.split('@')[1]?.toLowerCase() || '';
    const websiteDomain = extractDomain(lead.website);
    if (emailDomain && websiteDomain && domainsMatch(emailDomain, websiteDomain)) {
      score += 20;
      breakdown.push({ category: 'domain_match', points: 20, reason: 'Email domain matches website' });
    }
  }
  
  // +20: Good Google Maps rating (>= 4.0)
  if (lead.rating && lead.rating >= 4.0) {
    score += 20;
    breakdown.push({ category: 'rating', points: 20, reason: `High Google rating: ${lead.rating}` });
  } else if (lead.rating && lead.rating >= 3.0) {
    score += 10;
    breakdown.push({ category: 'rating', points: 10, reason: `Moderate Google rating: ${lead.rating}` });
  }
  
  // +10: Has phone number
  if (lead.phone && lead.phone.trim() !== '' && lead.phone.length >= 7) {
    score += 10;
    breakdown.push({ category: 'phone', points: 10, reason: 'Has phone number' });
  }
  
  // +10: Has full address
  if (lead.address && lead.address.trim().length > 10) {
    score += 10;
    breakdown.push({ category: 'address', points: 10, reason: 'Has complete address' });
  }
  
  // +5: Has state/province
  if (lead.state && lead.state.trim() !== '') {
    score += 5;
    breakdown.push({ category: 'state', points: 5, reason: 'Has state/province information' });
  }
  
  // Email confidence bonus
  if (lead.emailConfidence && lead.emailConfidence >= 70) {
    score += 10;
    breakdown.push({ category: 'email_confidence', points: 10, reason: `High email confidence: ${lead.emailConfidence}%` });
  } else if (lead.emailConfidence && lead.emailConfidence >= 40) {
    score += 5;
    breakdown.push({ category: 'email_confidence', points: 5, reason: `Medium email confidence: ${lead.emailConfidence}%` });
  }
  
  // PENALTIES
  
  // -20: Suspicious or inconsistent data
  if (hasInconsistentData(lead)) {
    score -= 20;
    breakdown.push({ category: 'inconsistent', points: -20, reason: 'Data appears inconsistent' });
  }
  
  // -15: Email not validated but exists
  if (lead.email && lead.email.trim() !== '' && lead.emailVerified !== 'true' && lead.emailConfidence === 0) {
    score -= 15;
    breakdown.push({ category: 'unvalidated_email', points: -15, reason: 'Email exists but not validated' });
  }
  
  // -10: Website unreachable (tracked via retry count)
  if (lead.websiteRetryCount && lead.websiteRetryCount >= 2) {
    score -= 10;
    breakdown.push({ category: 'website_unreachable', points: -10, reason: 'Website appears unreachable' });
  }
  
  // -5: Multiple sync failures
  if (lead.syncRetryCount && lead.syncRetryCount >= 2) {
    score -= 5;
    breakdown.push({ category: 'sync_issues', points: -5, reason: 'Has sync issues' });
  }
  
  // -10: Is a duplicate
  if (lead.isDuplicate === 'true') {
    score -= 10;
    breakdown.push({ category: 'duplicate', points: -10, reason: 'Marked as duplicate' });
  }
  
  // Normalize score to 0-100
  score = Math.max(0, Math.min(100, score));
  
  // Determine quality tier
  let quality: QualityTier;
  if (score >= 70) {
    quality = 'high';
  } else if (score >= 40) {
    quality = 'medium';
  } else {
    quality = 'low';
  }
  
  log('INFO', 'LEAD-SCORED', { 
    leadId: lead.id, 
    clinicName: lead.clinicName,
    score, 
    quality 
  });
  
  return { score, quality, breakdown };
}

function extractDomain(url: string): string {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    return parsed.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function domainsMatch(emailDomain: string, websiteDomain: string): boolean {
  const emailRoot = emailDomain.split('.').slice(-2).join('.');
  const websiteRoot = websiteDomain.split('.').slice(-2).join('.');
  return emailRoot === websiteRoot;
}

function hasInconsistentData(lead: Lead): boolean {
  // Check for obviously fake or test data
  if (/test|fake|demo|sample|example/i.test(lead.clinicName)) return true;
  
  // Check for mismatched city in address
  if (lead.address && lead.city) {
    const addressLower = lead.address.toLowerCase();
    const cityLower = lead.city.toLowerCase().split(',')[0].trim();
    // Only flag if address clearly mentions a different city
    if (addressLower.length > 20 && !addressLower.includes(cityLower.substring(0, 4))) {
      // Could be inconsistent, but not always
      return false;
    }
  }
  
  return false;
}

// Score all leads and update them
export function scoreAllLeads(leads: Lead[]): Map<number, ScoringResult> {
  const results = new Map<number, ScoringResult>();
  
  for (const lead of leads) {
    results.set(lead.id, scoreLead(lead));
  }
  
  log('INFO', `Batch scoring complete: ${results.size} leads scored`);
  return results;
}

// Get score statistics
export function getScoreStats(leads: Lead[]): {
  total: number;
  high: number;
  medium: number;
  low: number;
  averageScore: number;
} {
  const stats = { total: 0, high: 0, medium: 0, low: 0, averageScore: 0 };
  let totalScore = 0;
  
  for (const lead of leads) {
    stats.total++;
    totalScore += lead.score || 0;
    
    if (lead.quality === 'high') stats.high++;
    else if (lead.quality === 'medium') stats.medium++;
    else stats.low++;
  }
  
  stats.averageScore = stats.total > 0 ? Math.round(totalScore / stats.total) : 0;
  return stats;
}
