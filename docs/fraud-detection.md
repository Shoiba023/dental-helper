# Fraud Detection Documentation

## Overview

DentalLeadGenius implements AI-powered fraud detection to identify and filter out low-quality, fake, or suspicious leads before they enter the sales pipeline.

## Risk Scoring

### Score Ranges
- **0-19**: Trusted (Green) - High confidence lead
- **20-39**: Low Risk (Yellow) - Minor concerns
- **40-69**: Medium Risk (Orange) - Manual review recommended
- **70-100**: High Risk (Red) - Likely fraudulent

### Schema Fields
```typescript
interface Lead {
  aiFraudRiskScore: number;      // 0-100 risk score
  fraudReasons: string;          // JSON array of reasons
  // ... other fields
}
```

## Detection Signals

### Email Signals
| Signal | Weight | Description |
|--------|--------|-------------|
| Disposable domain | +30 | mailinator.com, tempmail.com, etc. |
| Free email for business | +10 | gmail.com for dental clinic |
| Catch-all domain | +15 | Domain accepts any address |
| Recently created domain | +20 | Domain < 30 days old |
| Invalid MX records | +25 | No valid mail server |
| Pattern matching | +15 | test@, fake@, asdf@ patterns |

### Website Signals
| Signal | Weight | Description |
|--------|--------|-------------|
| Parked domain | +40 | "This domain is for sale" |
| No SSL certificate | +15 | HTTP only, no HTTPS |
| Template website | +20 | Generic placeholder content |
| Mismatched business | +25 | Website doesn't match claimed business |
| Very new domain | +20 | Registered < 90 days ago |
| No contact info | +15 | Missing phone/email on site |

### Phone Signals
| Signal | Weight | Description |
|--------|--------|-------------|
| VoIP number | +10 | Not a landline |
| Invalid format | +30 | Wrong digit count |
| Disconnected | +40 | Number not in service |
| Toll-free for local | +15 | 1-800 for local business |
| Repeated digits | +20 | 555-555-5555 patterns |

### Business Signals
| Signal | Weight | Description |
|--------|--------|-------------|
| No Google Maps listing | +20 | Not found on Maps |
| Low review count | +10 | <5 reviews |
| Recent listing | +15 | Listed < 6 months ago |
| Address mismatch | +25 | Website vs Maps address differs |
| Generic name | +10 | "Dental Clinic 123" |

## Implementation

### Fraud Detection Service
```typescript
// server/fraud-detector-service.ts
interface FraudCheckResult {
  score: number;
  reasons: string[];
  recommendation: 'accept' | 'review' | 'reject';
}

async function checkLeadFraud(lead: Lead): Promise<FraudCheckResult> {
  const signals: { signal: string; weight: number }[] = [];
  
  // Check email
  if (isDisposableEmail(lead.email)) {
    signals.push({ signal: 'Disposable email domain', weight: 30 });
  }
  
  // Check website
  if (await isParkedDomain(lead.website)) {
    signals.push({ signal: 'Parked domain detected', weight: 40 });
  }
  
  // Calculate total score
  const score = Math.min(100, signals.reduce((sum, s) => sum + s.weight, 0));
  
  return {
    score,
    reasons: signals.map(s => s.signal),
    recommendation: score >= 70 ? 'reject' : score >= 40 ? 'review' : 'accept'
  };
}
```

### Disposable Email Domains
```typescript
const DISPOSABLE_DOMAINS = [
  'mailinator.com',
  'tempmail.com',
  'guerrillamail.com',
  'throwaway.email',
  '10minutemail.com',
  'fakeinbox.com',
  // ... hundreds more
];
```

### Parked Domain Detection
```typescript
async function isParkedDomain(url: string): Promise<boolean> {
  try {
    const html = await fetchWebpage(url);
    const parkedIndicators = [
      'domain is for sale',
      'parked free',
      'buy this domain',
      'this domain may be for sale',
      'godaddy.com/forsale',
      'sedoparking.com'
    ];
    return parkedIndicators.some(i => html.toLowerCase().includes(i));
  } catch {
    return false;
  }
}
```

## Enrichment Pipeline Integration

### Phase 5: Fraud Detection
```typescript
// In enrichment-pipeline.ts
async function runFraudDetectionPhase(leads: Lead[]): Promise<void> {
  for (const lead of leads) {
    const result = await checkLeadFraud(lead);
    
    await storage.updateLead(lead.id, {
      aiFraudRiskScore: result.score,
      fraudReasons: JSON.stringify(result.reasons),
      enrichmentPhase: 'scoring'
    });
  }
}
```

## Dashboard Integration

### Fraud Overview
```typescript
interface FraudStats {
  trusted: number;      // Score 0-19
  lowRisk: number;      // Score 20-39
  mediumRisk: number;   // Score 40-69
  highRisk: number;     // Score 70-100
}
```

### Lead List Indicators
- Visual badge for each risk level
- Hover tooltip with specific reasons
- Bulk review actions for medium risk
- Auto-hide high risk leads (configurable)

## Manual Review Workflow

### Review Queue
1. Filter leads by fraud score range
2. Display reasons for each flag
3. Allow override (mark as trusted/fraudulent)
4. Log reviewer decision
5. Update lead status

### Override Reasons
```typescript
interface FraudOverride {
  leadId: number;
  originalScore: number;
  newScore: number;
  reason: string;
  reviewerId: string;
  timestamp: Date;
}
```

## Reporting

### Fraud Report Metrics
- Total flagged leads
- Breakdown by risk level
- Most common fraud signals
- False positive rate
- Override frequency

### Export Format
```csv
lead_id,clinic_name,fraud_score,reasons,recommendation,override_status
123,Test Dental,75,"Disposable email,Parked domain",reject,none
124,Real Clinic,15,,accept,none
```

## Configuration

### Thresholds
```typescript
const FRAUD_CONFIG = {
  autoRejectThreshold: 80,    // Auto-reject above this score
  reviewThreshold: 40,         // Flag for review above this
  weights: {
    disposableEmail: 30,
    parkedDomain: 40,
    invalidPhone: 30,
    // ... configurable weights
  }
};
```

### Allowlists
```typescript
const ALLOWLISTED_DOMAINS = [
  'legitimatedental.com',
  'trustedpractice.org',
  // ... verified domains
];
```

## Best Practices

### Reducing False Positives
1. Start with higher thresholds
2. Monitor override patterns
3. Adjust weights based on data
4. Maintain allowlists
5. Regular model retraining

### Handling Edge Cases
- New businesses: Lower weight for "new domain"
- Rebranding: Check for historical data
- Franchise practices: Expect template sites
- Solo practitioners: May use free email

## Future Enhancements

### Planned Features
- Machine learning model
- Behavioral analysis
- IP reputation
- Device fingerprinting
- Cross-reference with known databases
