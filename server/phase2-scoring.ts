/**
 * PHASE-2 LEAD SCORING SYSTEM
 * 
 * Advanced scoring algorithm for dental clinic leads
 * 
 * SCORING FACTORS (1-10 scale):
 * - Website quality: Has website, SSL, modern design
 * - Years in business: Established clinics score higher
 * - Review count: More reviews = more patients
 * - Review rating: Higher ratings = better reputation
 * - Wealth score: Based on location, services offered
 * - Clinic type: Priority types score higher
 * 
 * PRIORITY CLINIC TYPES:
 * 1. Multi-location groups (x2 multiplier)
 * 2. Implant centers (x1.8 multiplier)
 * 3. Orthodontics (x1.7 multiplier)
 * 4. Cosmetic dentistry (x1.6 multiplier)
 * 5. Large clinics (x1.5 multiplier)
 */

import type { Lead } from '@shared/schema';

export interface Phase2Score {
  totalScore: number;       // 0-100 final score
  tier: 'A' | 'B' | 'C';    // Lead tier
  factors: {
    websiteQuality: number;
    yearsInBusiness: number;
    reviewCount: number;
    reviewRating: number;
    wealthScore: number;
    clinicType: number;
  };
  clinicTypeDetected: string;
  priorityMultiplier: number;
  isHighPriority: boolean;
}

const CLINIC_TYPE_KEYWORDS = {
  'multi-location': ['group', 'associates', 'partners', 'network', 'chain', 'multi'],
  'implant-center': ['implant', 'implants', 'oral surgery', 'surgical'],
  'orthodontics': ['ortho', 'braces', 'invisalign', 'aligners', 'orthodontic'],
  'cosmetic': ['cosmetic', 'aesthetic', 'smile', 'veneer', 'whitening', 'makeover'],
  'large-clinic': ['dental center', 'dental care center', 'dental group', 'family dental'],
  'specialty': ['periodontal', 'endodontic', 'pediatric', 'prosthodontic'],
};

const CLINIC_TYPE_MULTIPLIERS: Record<string, number> = {
  'multi-location': 2.0,
  'implant-center': 1.8,
  'orthodontics': 1.7,
  'cosmetic': 1.6,
  'large-clinic': 1.5,
  'specialty': 1.4,
  'general': 1.0,
};

const WEALTHY_AREAS = [
  'beverly hills', 'manhattan', 'miami beach', 'scottsdale', 'palm beach',
  'greenwich', 'palo alto', 'san francisco', 'newport beach', 'boca raton',
  'aspen', 'naples', 'la jolla', 'malibu', 'hamptons', 'westchester',
  'north shore', 'gold coast', 'upper east side', 'tribeca', 'soho',
  'west village', 'pacific heights', 'bel air', 'westwood', 'calabasas',
  'toronto', 'vancouver', 'calgary', 'montreal', 'ottawa',
];

/**
 * Detect clinic type from name and notes
 */
function detectClinicType(lead: Lead): { type: string; multiplier: number } {
  const searchText = `${lead.clinicName} ${lead.notes || ''} ${lead.address || ''}`.toLowerCase();
  
  for (const [type, keywords] of Object.entries(CLINIC_TYPE_KEYWORDS)) {
    for (const keyword of keywords) {
      if (searchText.includes(keyword)) {
        return { type, multiplier: CLINIC_TYPE_MULTIPLIERS[type] };
      }
    }
  }
  
  return { type: 'general', multiplier: 1.0 };
}

/**
 * Calculate website quality score (0-10)
 */
function scoreWebsiteQuality(lead: Lead): number {
  let score = 0;
  
  // Has website
  if (lead.website) {
    score += 4;
    
    // HTTPS (secure)
    if (lead.website.startsWith('https://')) {
      score += 2;
    }
    
    // Website confidence from discovery
    if (lead.websiteConfidence && lead.websiteConfidence > 70) {
      score += 2;
    }
    
    // Has contact page discovered
    if (lead.contactPageUrl) {
      score += 1;
    }
    
    // Has booking system
    if (lead.hasBookingSystem === 'true') {
      score += 1;
    }
  }
  
  return Math.min(10, score);
}

/**
 * Estimate years in business from clinic name patterns (0-10)
 */
function scoreYearsInBusiness(lead: Lead): number {
  const name = lead.clinicName.toLowerCase();
  let score = 5; // Default mid-range
  
  // Look for year indicators
  const yearMatch = name.match(/since\s*(\d{4})|est\.?\s*(\d{4})|(\d{4})/);
  if (yearMatch) {
    const year = parseInt(yearMatch[1] || yearMatch[2] || yearMatch[3]);
    const currentYear = new Date().getFullYear();
    const yearsOld = currentYear - year;
    
    if (yearsOld >= 30) score = 10;
    else if (yearsOld >= 20) score = 9;
    else if (yearsOld >= 15) score = 8;
    else if (yearsOld >= 10) score = 7;
    else if (yearsOld >= 5) score = 6;
    else score = 4;
  }
  
  // Bonus for established-sounding names
  if (name.includes('family') || name.includes('associates')) {
    score = Math.min(10, score + 1);
  }
  
  return score;
}

/**
 * Score review count (0-10)
 */
function scoreReviewCount(lead: Lead): number {
  const reviewCount = lead.rating ? Math.floor(lead.rating * 20) : 0; // Estimate
  
  if (reviewCount >= 500) return 10;
  if (reviewCount >= 200) return 9;
  if (reviewCount >= 100) return 8;
  if (reviewCount >= 50) return 7;
  if (reviewCount >= 25) return 6;
  if (reviewCount >= 10) return 5;
  if (reviewCount >= 5) return 4;
  if (reviewCount >= 1) return 3;
  return 2;
}

/**
 * Score review rating (0-10)
 */
function scoreReviewRating(lead: Lead): number {
  if (!lead.rating) return 5; // Default
  
  if (lead.rating >= 4.8) return 10;
  if (lead.rating >= 4.5) return 9;
  if (lead.rating >= 4.2) return 8;
  if (lead.rating >= 4.0) return 7;
  if (lead.rating >= 3.5) return 6;
  if (lead.rating >= 3.0) return 5;
  return 3;
}

/**
 * Score wealth based on location (0-10)
 */
function scoreWealth(lead: Lead): number {
  const location = `${lead.city} ${lead.address || ''}`.toLowerCase();
  
  // Check for wealthy areas
  for (const area of WEALTHY_AREAS) {
    if (location.includes(area)) {
      return 10;
    }
  }
  
  // State-based wealth indicators (US)
  const wealthyStates = ['CA', 'NY', 'FL', 'TX', 'MA', 'CT', 'NJ', 'WA', 'CO'];
  if (lead.state && wealthyStates.includes(lead.state.toUpperCase())) {
    return 7;
  }
  
  // Canada bonus
  if (lead.countryCode === 'CA' || lead.country?.toLowerCase().includes('canada')) {
    return 7;
  }
  
  return 5; // Default
}

/**
 * Score clinic type priority (0-10)
 */
function scoreClinicType(lead: Lead): number {
  const { type, multiplier } = detectClinicType(lead);
  
  // Convert multiplier to 0-10 scale
  // 2.0 -> 10, 1.0 -> 5
  return Math.min(10, Math.round((multiplier - 1) * 10 + 5));
}

/**
 * Calculate Phase-2 score for a lead
 */
export function calculatePhase2Score(lead: Lead): Phase2Score {
  const factors = {
    websiteQuality: scoreWebsiteQuality(lead),
    yearsInBusiness: scoreYearsInBusiness(lead),
    reviewCount: scoreReviewCount(lead),
    reviewRating: scoreReviewRating(lead),
    wealthScore: scoreWealth(lead),
    clinicType: scoreClinicType(lead),
  };
  
  // Calculate weighted base score (0-100)
  const weights = {
    websiteQuality: 0.15,
    yearsInBusiness: 0.10,
    reviewCount: 0.20,
    reviewRating: 0.20,
    wealthScore: 0.15,
    clinicType: 0.20,
  };
  
  let baseScore = 0;
  for (const [key, weight] of Object.entries(weights)) {
    baseScore += factors[key as keyof typeof factors] * weight * 10;
  }
  
  // Apply clinic type multiplier
  const { type, multiplier } = detectClinicType(lead);
  const totalScore = Math.min(100, Math.round(baseScore * multiplier));
  
  // Determine tier
  let tier: 'A' | 'B' | 'C';
  if (totalScore >= 70) tier = 'A';
  else if (totalScore >= 40) tier = 'B';
  else tier = 'C';
  
  return {
    totalScore,
    tier,
    factors,
    clinicTypeDetected: type,
    priorityMultiplier: multiplier,
    isHighPriority: multiplier > 1.3,
  };
}

/**
 * Get priority leads sorted by Phase-2 score
 */
export function sortLeadsByPhase2Score(leads: Lead[]): Lead[] {
  const scored = leads.map(lead => ({
    lead,
    score: calculatePhase2Score(lead),
  }));
  
  // Sort by total score descending, then by priority multiplier
  scored.sort((a, b) => {
    if (b.score.totalScore !== a.score.totalScore) {
      return b.score.totalScore - a.score.totalScore;
    }
    return b.score.priorityMultiplier - a.score.priorityMultiplier;
  });
  
  return scored.map(s => s.lead);
}

/**
 * Filter to only high-priority clinic types
 */
export function filterHighPriorityLeads(leads: Lead[]): Lead[] {
  return leads.filter(lead => {
    const score = calculatePhase2Score(lead);
    return score.isHighPriority || score.tier === 'A';
  });
}
