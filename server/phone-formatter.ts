/**
 * Phone Number Formatter for DentalMapsHelper
 * 
 * Supports multi-country formatting (US, CA, UK, AU)
 * with E.164 format output
 */

// Country code patterns
const COUNTRY_PATTERNS: Record<string, { code: string; regex: RegExp; format: (phone: string) => string }> = {
  US: {
    code: '+1',
    regex: /^1?(\d{3})(\d{3})(\d{4})$/,
    format: (phone: string) => {
      const match = phone.replace(/\D/g, '').match(/^1?(\d{3})(\d{3})(\d{4})$/);
      return match ? `+1${match[1]}${match[2]}${match[3]}` : phone;
    },
  },
  CA: {
    code: '+1',
    regex: /^1?(\d{3})(\d{3})(\d{4})$/,
    format: (phone: string) => {
      const match = phone.replace(/\D/g, '').match(/^1?(\d{3})(\d{3})(\d{4})$/);
      return match ? `+1${match[1]}${match[2]}${match[3]}` : phone;
    },
  },
  UK: {
    code: '+44',
    regex: /^(?:0|44)?(\d{4,5})(\d{6})$/,
    format: (phone: string) => {
      const digits = phone.replace(/\D/g, '').replace(/^(0|44)/, '');
      return `+44${digits}`;
    },
  },
  AU: {
    code: '+61',
    regex: /^(?:0|61)?(\d{9})$/,
    format: (phone: string) => {
      const digits = phone.replace(/\D/g, '').replace(/^(0|61)/, '');
      return `+61${digits}`;
    },
  },
};

// City/State to country mapping
const LOCATION_COUNTRY_MAP: Record<string, string> = {
  // US States
  'california': 'US', 'ca': 'US', 'texas': 'US', 'tx': 'US',
  'florida': 'US', 'fl': 'US', 'new york': 'US', 'ny': 'US',
  'pennsylvania': 'US', 'pa': 'US', 'illinois': 'US', 'il': 'US',
  'ohio': 'US', 'georgia': 'US', 'ga': 'US', 'michigan': 'US', 'mi': 'US',
  'arizona': 'US', 'az': 'US', 'washington': 'US', 'wa': 'US',
  'colorado': 'US', 'co': 'US', 'massachusetts': 'US', 'ma': 'US',
  'virginia': 'US', 'va': 'US', 'maryland': 'US', 'md': 'US',
  'new jersey': 'US', 'nj': 'US', 'oregon': 'US', 'or': 'US',
  'nevada': 'US', 'nv': 'US', 'tennessee': 'US', 'tn': 'US',
  'north carolina': 'US', 'nc': 'US', 'indiana': 'US', 'in': 'US',
  'minnesota': 'US', 'mn': 'US', 'missouri': 'US', 'mo': 'US',
  'wisconsin': 'US', 'wi': 'US', 'connecticut': 'US', 'ct': 'US',
  
  // Canadian Provinces
  'ontario': 'CA', 'on': 'CA', 'quebec': 'CA', 'qc': 'CA',
  'british columbia': 'CA', 'bc': 'CA', 'alberta': 'CA', 'ab': 'CA',
  'manitoba': 'CA', 'mb': 'CA', 'saskatchewan': 'CA', 'sk': 'CA',
  'nova scotia': 'CA', 'ns': 'CA', 'new brunswick': 'CA', 'nb': 'CA',
  'calgary': 'CA', 'toronto': 'CA', 'vancouver': 'CA', 'montreal': 'CA',
  'edmonton': 'CA', 'ottawa': 'CA', 'winnipeg': 'CA',
  
  // UK
  'england': 'UK', 'scotland': 'UK', 'wales': 'UK', 'northern ireland': 'UK',
  'london': 'UK', 'manchester': 'UK', 'birmingham': 'UK', 'leeds': 'UK',
  'liverpool': 'UK', 'bristol': 'UK', 'edinburgh': 'UK', 'glasgow': 'UK',
  
  // Australia
  'new south wales': 'AU', 'nsw': 'AU', 'victoria': 'AU', 'vic': 'AU',
  'queensland': 'AU', 'qld': 'AU', 'western australia': 'AU', 'wa': 'AU',
  'south australia': 'AU', 'sa': 'AU', 'tasmania': 'AU', 'tas': 'AU',
  'sydney': 'AU', 'melbourne': 'AU', 'brisbane': 'AU', 'perth': 'AU',
  'adelaide': 'AU',
};

// Country name mapping
const COUNTRY_NAME_MAP: Record<string, string> = {
  'usa': 'US', 'united states': 'US', 'america': 'US', 'us': 'US',
  'canada': 'CA', 'ca': 'CA',
  'uk': 'UK', 'united kingdom': 'UK', 'britain': 'UK', 'england': 'UK', 'gb': 'UK',
  'australia': 'AU', 'au': 'AU',
};

/**
 * Detect country code from city/state/country
 */
export function detectCountryCode(city?: string | null, country?: string | null): string {
  // First try country name
  if (country) {
    const normalized = country.toLowerCase().trim();
    if (COUNTRY_NAME_MAP[normalized]) {
      return COUNTRY_NAME_MAP[normalized];
    }
  }
  
  // Then try city/state
  if (city) {
    const normalized = city.toLowerCase().trim();
    // Check direct match
    if (LOCATION_COUNTRY_MAP[normalized]) {
      return LOCATION_COUNTRY_MAP[normalized];
    }
    // Check if contains
    for (const [location, countryCode] of Object.entries(LOCATION_COUNTRY_MAP)) {
      if (normalized.includes(location)) {
        return countryCode;
      }
    }
  }
  
  // Default to US
  return 'US';
}

/**
 * Format phone number to E.164
 */
export function formatPhoneE164(phone: string, countryCode: string = 'US'): string | null {
  if (!phone) return null;
  
  // Clean the phone number
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length < 7 || cleaned.length > 15) return null;
  
  // Get formatter for country
  const formatter = COUNTRY_PATTERNS[countryCode];
  if (!formatter) return null;
  
  try {
    return formatter.format(cleaned);
  } catch {
    return null;
  }
}

/**
 * Validate phone number format
 */
export function isValidPhone(phone: string, countryCode: string = 'US'): boolean {
  if (!phone) return false;
  
  const cleaned = phone.replace(/\D/g, '');
  const formatter = COUNTRY_PATTERNS[countryCode];
  
  if (!formatter) return false;
  
  return formatter.regex.test(cleaned);
}

/**
 * Format phone for display (human readable)
 */
export function formatPhoneDisplay(phone: string, countryCode: string = 'US'): string {
  if (!phone) return '';
  
  const cleaned = phone.replace(/\D/g, '');
  
  if (countryCode === 'US' || countryCode === 'CA') {
    const match = cleaned.match(/^1?(\d{3})(\d{3})(\d{4})$/);
    if (match) {
      return `(${match[1]}) ${match[2]}-${match[3]}`;
    }
  } else if (countryCode === 'UK') {
    const digits = cleaned.replace(/^(0|44)/, '');
    if (digits.length >= 10) {
      return `+44 ${digits.substring(0, 4)} ${digits.substring(4)}`;
    }
  } else if (countryCode === 'AU') {
    const digits = cleaned.replace(/^(0|61)/, '');
    if (digits.length >= 9) {
      return `+61 ${digits.substring(0, 1)} ${digits.substring(1, 5)} ${digits.substring(5)}`;
    }
  }
  
  return phone;
}
