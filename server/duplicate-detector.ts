import type { Lead } from "@shared/schema";

const LOG_PREFIX = "[DUPLICATE-DETECTOR]";

function log(level: string, message: string, data?: any) {
  const timestamp = new Date().toISOString();
  const logData = data ? ` ${JSON.stringify(data)}` : '';
  console.log(`[${timestamp}] ${LOG_PREFIX} [${level}] ${message}${logData}`);
}

export interface DuplicateMatch {
  leadId: number;
  matchedLeadId: number;
  matchScore: number; // 0-100 similarity
  matchReasons: string[];
  action: 'merge' | 'flag' | 'skip';
}

export interface MergeResult {
  masterId: number;
  duplicateIds: number[];
  mergedFields: string[];
}

// Normalize text for comparison
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ');
}

// Normalize clinic name (remove common suffixes)
function normalizeClinicName(name: string): string {
  return normalizeText(name)
    .replace(/\b(dental|dentistry|clinic|center|centre|office|care|group|associates|dds|dmd|pc|llc|inc|pllc|pa|md)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Extract domain root from URL
function extractDomainRoot(url: string): string {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    const hostname = parsed.hostname.replace(/^www\./, '').toLowerCase();
    return hostname.split('.').slice(0, -1).join('.'); // Remove TLD
  } catch {
    return '';
  }
}

// Normalize phone number (digits only)
function normalizePhone(phone: string): string {
  return phone.replace(/[^0-9]/g, '').slice(-10); // Last 10 digits
}

// Normalize address for fuzzy matching
function normalizeAddress(address: string): string {
  return normalizeText(address)
    .replace(/\b(suite|ste|unit|apt|apartment|floor|fl|building|bldg|room|rm)\b/g, '')
    .replace(/\b(street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|way|court|ct|circle|cir)\b/g, '')
    .replace(/\b(north|south|east|west|n|s|e|w|nw|ne|sw|se)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Calculate string similarity (Jaccard index on words)
function calculateSimilarity(str1: string, str2: string): number {
  if (!str1 || !str2) return 0;
  
  const words1 = new Set(str1.split(' ').filter(w => w.length > 2));
  const words2 = new Set(str2.split(' ').filter(w => w.length > 2));
  
  if (words1.size === 0 || words2.size === 0) return 0;
  
  const intersection = Array.from(words1).filter(w => words2.has(w));
  const unionSize = words1.size + words2.size - intersection.length;
  
  return (intersection.length / unionSize) * 100;
}

// Check if two leads are duplicates
export function findDuplicateMatch(lead: Lead, existingLeads: Lead[]): DuplicateMatch | null {
  let bestMatch: DuplicateMatch | null = null;
  
  for (const existing of existingLeads) {
    // Skip self-comparison
    if (existing.id === lead.id) continue;
    
    // Skip if already marked as duplicate
    if (existing.isDuplicate === 'true') continue;
    
    const matchReasons: string[] = [];
    let matchScore = 0;
    
    // Check 1: Exact email match (40 points)
    if (lead.email && existing.email && 
        lead.email.toLowerCase() === existing.email.toLowerCase()) {
      matchScore += 40;
      matchReasons.push('Exact email match');
    }
    
    // Check 2: Domain root match (25 points)
    if (lead.website && existing.website) {
      const domain1 = extractDomainRoot(lead.website);
      const domain2 = extractDomainRoot(existing.website);
      if (domain1 && domain2 && domain1 === domain2) {
        matchScore += 25;
        matchReasons.push('Same website domain');
      }
    }
    
    // Check 3: Google Maps URL match (50 points - definitive)
    if (lead.googleMapsUrl && existing.googleMapsUrl) {
      const placeId1 = extractPlaceId(lead.googleMapsUrl);
      const placeId2 = extractPlaceId(existing.googleMapsUrl);
      if (placeId1 && placeId2 && placeId1 === placeId2) {
        matchScore += 50;
        matchReasons.push('Same Google Place ID');
      }
    }
    
    // Check 4: Phone number match (35 points)
    if (lead.phone && existing.phone) {
      const phone1 = normalizePhone(lead.phone);
      const phone2 = normalizePhone(existing.phone);
      if (phone1.length >= 7 && phone2.length >= 7 && phone1 === phone2) {
        matchScore += 35;
        matchReasons.push('Same phone number');
      }
    }
    
    // Check 5: Clinic name similarity (20-30 points)
    const name1 = normalizeClinicName(lead.clinicName);
    const name2 = normalizeClinicName(existing.clinicName);
    const nameSimilarity = calculateSimilarity(name1, name2);
    
    if (nameSimilarity >= 90) {
      matchScore += 30;
      matchReasons.push(`High clinic name similarity (${Math.round(nameSimilarity)}%)`);
    } else if (nameSimilarity >= 70) {
      matchScore += 20;
      matchReasons.push(`Moderate clinic name similarity (${Math.round(nameSimilarity)}%)`);
    }
    
    // Check 6: Address similarity (15-25 points)
    if (lead.address && existing.address) {
      const addr1 = normalizeAddress(lead.address);
      const addr2 = normalizeAddress(existing.address);
      const addrSimilarity = calculateSimilarity(addr1, addr2);
      
      if (addrSimilarity >= 80) {
        matchScore += 25;
        matchReasons.push(`High address similarity (${Math.round(addrSimilarity)}%)`);
      } else if (addrSimilarity >= 60) {
        matchScore += 15;
        matchReasons.push(`Moderate address similarity (${Math.round(addrSimilarity)}%)`);
      }
    }
    
    // Check 7: Same city (5 points boost if other matches exist)
    if (matchScore > 0 && lead.city && existing.city) {
      const city1 = normalizeText(lead.city.split(',')[0]);
      const city2 = normalizeText(existing.city.split(',')[0]);
      if (city1 === city2) {
        matchScore += 5;
        matchReasons.push('Same city');
      }
    }
    
    // Determine if this is a duplicate
    if (matchScore >= 50) {
      const action: 'merge' | 'flag' | 'skip' = 
        matchScore >= 70 ? 'merge' : 
        matchScore >= 50 ? 'flag' : 'skip';
      
      if (!bestMatch || matchScore > bestMatch.matchScore) {
        bestMatch = {
          leadId: lead.id,
          matchedLeadId: existing.id,
          matchScore,
          matchReasons,
          action
        };
      }
    }
  }
  
  if (bestMatch) {
    log('INFO', 'DUPLICATE-DETECTED', {
      leadId: bestMatch.leadId,
      matchedLeadId: bestMatch.matchedLeadId,
      matchScore: bestMatch.matchScore,
      reasons: bestMatch.matchReasons
    });
  }
  
  return bestMatch;
}

// Extract Place ID from Google Maps URL
function extractPlaceId(url: string): string | null {
  // Match place_id: pattern
  const placeIdMatch = url.match(/place_id[=:]([^&\s]+)/i);
  if (placeIdMatch) return placeIdMatch[1];
  
  // Match CID pattern (ChIJ...)
  const cidMatch = url.match(/(ChIJ[a-zA-Z0-9_-]+)/);
  if (cidMatch) return cidMatch[1];
  
  return null;
}

// Merge duplicate leads - keep best data from each
export function mergeLeads(master: Lead, duplicate: Lead): Partial<Lead> {
  const merged: Partial<Lead> = {};
  const mergedFields: string[] = [];
  
  // For each field, keep the "better" value
  
  // Keep longer/more complete values
  if (!master.contactPerson && duplicate.contactPerson) {
    merged.contactPerson = duplicate.contactPerson;
    mergedFields.push('contactPerson');
  }
  
  if (!master.phone && duplicate.phone) {
    merged.phone = duplicate.phone;
    mergedFields.push('phone');
  }
  
  if (!master.email && duplicate.email) {
    merged.email = duplicate.email;
    merged.emailVerified = duplicate.emailVerified;
    merged.emailConfidence = duplicate.emailConfidence;
    mergedFields.push('email');
  } else if (master.email && duplicate.email) {
    // Keep email with higher confidence
    if ((duplicate.emailConfidence || 0) > (master.emailConfidence || 0)) {
      merged.email = duplicate.email;
      merged.emailVerified = duplicate.emailVerified;
      merged.emailConfidence = duplicate.emailConfidence;
      mergedFields.push('email (higher confidence)');
    }
  }
  
  if (!master.website && duplicate.website) {
    merged.website = duplicate.website;
    merged.websiteConfidence = duplicate.websiteConfidence;
    mergedFields.push('website');
  }
  
  if (!master.address && duplicate.address) {
    merged.address = duplicate.address;
    mergedFields.push('address');
  } else if (master.address && duplicate.address && 
             duplicate.address.length > master.address.length) {
    merged.address = duplicate.address;
    mergedFields.push('address (more complete)');
  }
  
  if (!master.state && duplicate.state) {
    merged.state = duplicate.state;
    mergedFields.push('state');
  }
  
  if (!master.rating && duplicate.rating) {
    merged.rating = duplicate.rating;
    mergedFields.push('rating');
  }
  
  // Combine notes
  if (duplicate.notes && (!master.notes || !master.notes.includes(duplicate.notes))) {
    merged.notes = master.notes 
      ? `${master.notes}; ${duplicate.notes}` 
      : duplicate.notes;
    mergedFields.push('notes');
  }
  
  // Keep higher score
  if ((duplicate.score || 0) > (master.score || 0)) {
    // Don't merge score - will be recalculated
  }
  
  log('INFO', 'LEADS-MERGED', {
    masterId: master.id,
    duplicateId: duplicate.id,
    mergedFields
  });
  
  return merged;
}

// Find all duplicates in a lead set
export function findAllDuplicates(leads: Lead[]): DuplicateMatch[] {
  const duplicates: DuplicateMatch[] = [];
  const processed = new Set<number>();
  
  for (const lead of leads) {
    if (processed.has(lead.id)) continue;
    
    const match = findDuplicateMatch(lead, leads);
    if (match) {
      duplicates.push(match);
      processed.add(match.leadId);
    }
  }
  
  log('INFO', `Found ${duplicates.length} potential duplicates in ${leads.length} leads`);
  return duplicates;
}

// Get duplicate statistics
export function getDuplicateStats(leads: Lead[]): {
  total: number;
  duplicates: number;
  masters: number;
} {
  let duplicates = 0;
  const masterIds = new Set<number>();
  
  for (const lead of leads) {
    if (lead.isDuplicate === 'true') {
      duplicates++;
      if (lead.duplicateOf) {
        masterIds.add(lead.duplicateOf);
      }
    }
  }
  
  return {
    total: leads.length,
    duplicates,
    masters: masterIds.size
  };
}
