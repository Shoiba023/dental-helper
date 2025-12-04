# Clinic Onboarding Documentation

## Overview

The clinic onboarding process ensures dental practices are fully set up and trained to maximize the value of DentalLeadGenius within 48 hours.

## Onboarding Timeline

### Hour 0-2: Account Setup
1. Practice information collection
2. Phone number provisioning
3. Account creation
4. Initial configuration

### Hour 2-24: Integration
1. Calendar system connection
2. Practice management software integration
3. Staff account creation
4. Custom greeting configuration

### Hour 24-48: Training & Go-Live
1. Staff training session
2. Test calls
3. Final configuration review
4. Go-live confirmation

## Onboarding Checklist

### Practice Information
- [ ] Practice name
- [ ] Contact person
- [ ] Email address
- [ ] Phone number
- [ ] Physical address
- [ ] Business hours
- [ ] Number of locations

### Technical Setup
- [ ] Phone number provisioned
- [ ] Calendar connected
- [ ] Practice management software integrated
- [ ] Custom greetings recorded
- [ ] Call routing configured

### Staff Training
- [ ] Admin training completed
- [ ] Staff training completed
- [ ] Test calls performed
- [ ] FAQ reviewed
- [ ] Support contact provided

### Go-Live
- [ ] All integrations verified
- [ ] Voicemail forwarding configured
- [ ] Google Business listing updated
- [ ] Website contact page updated
- [ ] Launch confirmation sent

## Integration Guide

### Calendar Systems

#### Google Calendar
```javascript
// OAuth2 scopes required
const scopes = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly'
];
```

#### Microsoft Outlook
```javascript
// Graph API permissions
const permissions = [
  'Calendars.ReadWrite',
  'Calendars.ReadWrite.Shared'
];
```

### Practice Management Software

Supported integrations:
- Dentrix
- Eaglesoft
- Open Dental
- Curve Dental
- Denticon

### Phone System

Call forwarding setup:
1. Configure voicemail redirect
2. Set up after-hours forwarding
3. Configure business hours routing
4. Test all scenarios

## Custom Greeting Configuration

### Standard Greeting Template
```
Thank you for calling {{practiceName}}. 
This is your AI assistant, and I'm here to help 24/7.

I can help you with:
- Scheduling appointments
- Answering questions about services
- Providing office hours and directions
- Taking messages for the team

How may I assist you today?
```

### After-Hours Greeting
```
Thank you for calling {{practiceName}}. 
Our office is currently closed, but I can still help you.

I can schedule an appointment for you, or if this is a dental emergency, 
I can provide guidance on next steps.

What can I help you with?
```

## Training Resources

### Admin Training (30 minutes)
1. Dashboard overview
2. Analytics interpretation
3. Lead management
4. Settings configuration
5. Billing management

### Staff Training (15 minutes)
1. Checking messages
2. Reviewing call logs
3. Manual call transfers
4. Emergency protocols

## Support Escalation

### Tier 1: Self-Service
- Help center articles
- Video tutorials
- FAQ documentation

### Tier 2: Email Support
- Response time: 4 hours
- Priority support for Growth/Elite plans

### Tier 3: Phone Support
- Elite plan only
- Dedicated account manager
- 1-hour response time

## Success Metrics

### Week 1 Targets
- 95%+ call answer rate
- 3+ appointments booked
- Staff training complete
- All integrations active

### Month 1 Targets
- $3,000+ revenue recovered
- <5% no-show rate
- 90%+ patient satisfaction
- Full feature adoption

## Common Issues & Solutions

### Issue: Calls Not Forwarding
**Solution**: Verify carrier settings, test with direct dial, check voicemail configuration.

### Issue: Calendar Not Syncing
**Solution**: Re-authorize OAuth, check timezone settings, verify calendar selection.

### Issue: Wrong Business Hours
**Solution**: Update hours in settings, verify timezone, test boundary calls.

## Post-Onboarding Support

- Weekly check-in calls (first month)
- Monthly performance reviews
- Quarterly business reviews (Elite)
- 24/7 technical support
