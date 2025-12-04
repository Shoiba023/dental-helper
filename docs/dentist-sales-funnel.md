# Dentist Sales Funnel Documentation

## Overview

The DentalLeadGenius sales funnel is designed to convert dental practices from initial awareness to paying customers through a 10-step automated process.

## 10-Step Sales Funnel

### Step 1: Awareness (Landing Page)
**Page**: `/`
- A/B headline testing ("24/7 AI Receptionist" vs "Never Miss Another Call")
- Social proof: testimonials, statistics
- Clear value proposition
- Multiple CTAs to demo booking

### Step 2: Interest (Pricing Page)
**Page**: `/pricing`
- Three-tier pricing: Starter ($297), Growth ($597), Elite ($1297)
- Feature comparison
- ROI calculator
- FAQ section

### Step 3: Consideration (Demo Booking)
**Page**: `/demo`
- Simple booking form
- Practice type selection
- Calendar integration
- Immediate confirmation

### Step 4: Demo (Scheduled Call)
**Process**:
- 30-minute Zoom demo
- Live AI receptionist demonstration
- Practice-specific Q&A
- Next steps discussion

### Step 5: Trial Activation
**Automated**:
- 14-day free trial
- No credit card required
- Full feature access
- Immediate phone number provisioning

### Step 6: Nurture Sequence
**5-Day Email Campaign**:
- Day 0: Welcome + setup guide
- Day 1: First 24-hour report
- Day 3: Optimization tips
- Day 5: Results + conversion offer

### Step 7: Conversion
**Trigger Points**:
- End of trial reminder
- Success metrics
- Upgrade CTA

### Step 8: Onboarding
**Process**:
- Calendar integration
- Phone number setup
- Staff training
- Custom greeting configuration

### Step 9: Expansion
**Upsell Opportunities**:
- Multi-location support
- Advanced integrations
- White-label options
- Custom features

### Step 10: Advocacy
**Programs**:
- Referral program
- Case study participation
- Review requests
- Partner program

## Key Metrics to Track

### Funnel Metrics
- Visitor → Demo booking rate
- Demo → Trial conversion rate
- Trial → Paid conversion rate
- Monthly churn rate

### Revenue Metrics
- Average Revenue Per User (ARPU)
- Customer Lifetime Value (CLV)
- Customer Acquisition Cost (CAC)
- Monthly Recurring Revenue (MRR)

### Engagement Metrics
- Email open rates
- Demo show rates
- Feature adoption
- NPS score

## Nurture Campaign Templates

### Welcome Email (Day 0)
```
Subject: Welcome to {{practiceName}} - Your AI Receptionist is Ready!

Hi {{firstName}},

Welcome to DentalLeadGenius! Your 24/7 AI Receptionist is now active.

What's Next:
1. Phone number provisioning
2. Calendar sync
3. First call report within 24 hours

Best,
The DentalLeadGenius Team
```

### Results Email (Day 5)
```
Subject: Your First Week Results - {{practiceName}}

Hi {{firstName}},

Your 7-Day Summary:
- Calls Handled: {{totalCalls}}
- Appointments Booked: {{totalAppointments}}
- Estimated Revenue: {{estimatedRevenue}}

Ready to continue? Lock in your Growth plan now.

Best,
The DentalLeadGenius Team
```

## SMS Templates

### Demo Reminder
```
Reminder: Your DentalLeadGenius demo is tomorrow at {{time}}. 
Reply CONFIRM to confirm or RESCHEDULE to change.
```

### Trial Ending
```
{{firstName}}, your free trial ends in 3 days! 
Most practices recover $5K+ monthly. 
Reply UPGRADE to continue.
```

## API Endpoints

### POST /api/demo/book
Book a demo session.

### POST /api/campaigns/start
Start nurture campaign for a lead.

### GET /api/campaigns
Get all available campaigns and active nurtures.

## Implementation Notes

1. **A/B Testing**: Landing page randomly assigns headline variants
2. **Email Delivery**: Integrate with SendGrid or Mailgun for production
3. **SMS Delivery**: Configure Twilio for SMS campaigns
4. **Analytics**: Track funnel stage conversions in analytics dashboard
