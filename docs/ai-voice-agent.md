# AI Voice Agent Documentation

## Overview

The AI Voice Agent is the core technology powering DentalLeadGenius's 24/7 receptionist service. It handles inbound calls, schedules appointments, and provides information to patients.

## Capabilities

### Call Handling
- Instant call answering (no hold times)
- Natural language understanding
- Multi-turn conversations
- Context retention
- Emotional intelligence

### Appointment Scheduling
- Real-time calendar availability check
- Appointment type recognition
- Conflict detection
- Confirmation and reminder sending
- Rescheduling and cancellation

### Information Provision
- Business hours
- Location and directions
- Services and pricing
- Insurance acceptance
- Emergency protocols

### Message Taking
- Caller identification
- Reason for call
- Callback preferences
- Priority classification
- Staff notification

## Conversation Flows

### New Patient Scheduling
```
AI: Thank you for calling Smile Dental. How may I help you today?

Caller: I'd like to schedule an appointment.

AI: I'd be happy to help you schedule an appointment. 
    Are you a new patient or have you visited us before?

Caller: I'm a new patient.

AI: Welcome! I can get you set up with a new patient examination. 
    These appointments are typically 60 minutes and include 
    a comprehensive exam and cleaning. 
    
    I have availability this Thursday at 10 AM or Friday at 2 PM. 
    Which works better for you?

Caller: Thursday at 10 works.

AI: Perfect! I've scheduled your new patient exam for Thursday, 
    December 5th at 10 AM with Dr. Smith. 
    
    Can I get your name and phone number for confirmation?
```

### Emergency Handling
```
AI: I understand this is urgent. Let me help you right away.

    If you're experiencing severe pain, uncontrollable bleeding, 
    or facial swelling, please go to the nearest emergency room.

    For other dental emergencies, I can schedule you for our 
    next available emergency slot, which is [TIME].

    Or I can have Dr. Smith call you back within 30 minutes.

    Which would you prefer?
```

## Voice Configuration

### Voice Characteristics
- Natural, warm tone
- Professional but friendly
- Clear pronunciation
- Appropriate pacing
- Gender: Configurable

### Language Support
- English (US, UK, AU, CA)
- Spanish (planned)
- French Canadian (planned)

## Integration Architecture

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│   Caller    │────▶│  Telephony   │────▶│  AI Voice   │
│             │◀────│   (Twilio)   │◀────│    Engine   │
└─────────────┘     └──────────────┘     └─────────────┘
                                                │
                           ┌────────────────────┼────────────────────┐
                           ▼                    ▼                    ▼
                    ┌─────────────┐      ┌─────────────┐      ┌─────────────┐
                    │  Calendar   │      │  Practice   │      │    CRM      │
                    │   System    │      │ Management  │      │  Storage    │
                    └─────────────┘      └─────────────┘      └─────────────┘
```

## Telephony Integration

### Twilio Configuration
```javascript
// Example Twilio webhook handler
app.post('/api/voice/incoming', async (req, res) => {
  const twiml = new VoiceResponse();
  
  // Start AI conversation
  twiml.connect().stream({
    url: 'wss://your-server.com/ai-voice-stream'
  });
  
  res.type('text/xml');
  res.send(twiml.toString());
});
```

### Call Flow States
1. **Ringing**: Call detected
2. **Answered**: AI picks up
3. **Conversing**: Active dialogue
4. **Transferring**: Handoff to human (if needed)
5. **Completed**: Call ended
6. **Processing**: Post-call tasks

## AI Training Scripts

### Greeting Variations
```
Standard: "Thank you for calling [Practice]. How may I help you?"
Friendly: "Hi there! You've reached [Practice]. What can I do for you today?"
Professional: "Good [morning/afternoon]. [Practice], how may I direct your call?"
```

### Common Intents
- `schedule_appointment`
- `cancel_appointment`
- `reschedule_appointment`
- `get_hours`
- `get_location`
- `speak_to_human`
- `emergency`
- `insurance_question`
- `pricing_question`

### Entity Extraction
- Date/Time: "next Thursday at 2pm"
- Name: "Dr. Smith", "Sarah Johnson"
- Procedure: "cleaning", "root canal"
- Insurance: "Delta Dental", "Cigna"

## Performance Metrics

### Quality Metrics
- Intent recognition accuracy: >95%
- Appointment booking success rate: >90%
- Customer satisfaction score: >4.5/5
- First-call resolution: >85%

### Operational Metrics
- Average call duration: 3-4 minutes
- Peak concurrent calls: Configurable
- System uptime: 99.9%
- Response latency: <500ms

## Error Handling

### Fallback Scenarios
1. **Low confidence**: Ask for clarification
2. **Unknown intent**: Offer menu of options
3. **Technical issue**: Apologize and offer callback
4. **Emergency detected**: Immediate escalation

### Human Handoff Triggers
- Caller requests human
- 3+ failed intent recognitions
- Emergency situation
- Complex insurance question
- Complaint handling

## Security & Compliance

### HIPAA Compliance
- No PHI stored in call logs
- Encrypted transmissions
- Access controls
- Audit logging

### Data Retention
- Call recordings: 30 days
- Transcripts: 90 days
- Analytics: Indefinite (anonymized)

## Future Enhancements

### Planned Features
- Multi-language support
- Video consultation scheduling
- Insurance verification
- Payment processing
- Recall campaign automation
