import { storage } from "./storage";
import type { Lead } from "@shared/schema";

export interface NurtureTemplate {
  id: string;
  day: number;
  subject: string;
  body: string;
  smsText?: string;
}

export interface CampaignConfig {
  id: string;
  name: string;
  type: "5-day" | "reactivation" | "custom";
  templates: NurtureTemplate[];
  active: boolean;
}

const NURTURE_TEMPLATES: NurtureTemplate[] = [
  {
    id: "day-0-instant",
    day: 0,
    subject: "Welcome to {{practiceName}} - Your AI Receptionist is Ready!",
    body: `Hi {{firstName}},

Welcome to DentalLeadGenius! We're thrilled to have {{practiceName}} on board.

Your 24/7 AI Receptionist is now active and ready to:
- Answer every call instantly
- Book appointments automatically
- Send appointment reminders
- Recover missed opportunities

**What's Next?**
1. Your dedicated phone number is being provisioned
2. We'll sync with your calendar system
3. You'll receive your first call report within 24 hours

Have questions? Reply to this email or call our support team.

Best regards,
The DentalLeadGenius Team

P.S. Most practices see their first recovered appointment within 48 hours!`,
    smsText: `Welcome to DentalLeadGenius! Your AI Receptionist for {{practiceName}} is now active. Check your email for setup details.`,
  },
  {
    id: "day-1-setup",
    day: 1,
    subject: "Your First 24 Hours - {{practiceName}} Call Report",
    body: `Hi {{firstName}},

Great news! Your AI Receptionist has been active for 24 hours. Here's what's happened:

**Quick Stats:**
- Calls Handled: {{callsHandled}}
- Appointments Booked: {{appointmentsBooked}}
- Messages Taken: {{messagesTaken}}

**Pro Tips for Maximum ROI:**
1. Make sure your voicemail redirects to our AI line
2. Update your Google Business listing with the new number
3. Add the number to your website contact page

Need help with setup? Our team is here to assist.

Best,
The DentalLeadGenius Team`,
    smsText: `{{practiceName}}: Your AI handled {{callsHandled}} calls yesterday! Check your dashboard for details.`,
  },
  {
    id: "day-3-optimization",
    day: 3,
    subject: "Optimize Your AI Receptionist - Week 1 Tips",
    body: `Hi {{firstName}},

You're 3 days into your DentalLeadGenius journey! Here are some optimization tips:

**Boost Your Results:**
- [ ] Enable after-hours call forwarding
- [ ] Set up appointment confirmation SMS
- [ ] Connect your practice management software
- [ ] Review and approve AI responses

**Your Week 1 Goal:**
Aim for a 95%+ call answer rate. Currently, practices like yours recover an average of $3,000-$5,000 in missed revenue during the first week.

Reply with "OPTIMIZE" and we'll schedule a quick call to maximize your setup.

Best,
The DentalLeadGenius Team`,
    smsText: `{{practiceName}}: Week 1 tip - Enable after-hours forwarding to capture late-night appointment requests!`,
  },
  {
    id: "day-5-results",
    day: 5,
    subject: "Your First Week Results - {{practiceName}}",
    body: `Hi {{firstName}},

Congratulations on completing your first week with DentalLeadGenius!

**Your 7-Day Summary:**
- Total Calls Handled: {{totalCalls}}
- Appointments Booked: {{totalAppointments}}
- Estimated Revenue Recovered: {{estimatedRevenue}}
- Call Answer Rate: {{answerRate}}%

**What Practices Like Yours Are Seeing:**
- 40% increase in new patient bookings
- 70% reduction in no-shows
- $10,000+ monthly revenue recovery

**Ready to Go Full Power?**
Your trial ends in {{daysRemaining}} days. Lock in your Growth plan now and get:
- Priority phone support
- Advanced analytics dashboard
- Multi-location support (if needed)

[Upgrade Now] or reply to discuss your results.

Best,
The DentalLeadGenius Team`,
    smsText: `{{practiceName}}: Your first week is complete! Check your email for results and exclusive upgrade offer.`,
  },
  {
    id: "reactivation",
    day: 14,
    subject: "We Miss You, {{firstName}} - Special Offer Inside",
    body: `Hi {{firstName}},

We noticed {{practiceName}} hasn't been active lately. Is everything okay?

We understand that implementing new technology takes time. That's why we want to help:

**Special Comeback Offer:**
- 50% off your first month
- Free white-glove setup assistance
- Personal onboarding call

**Plus, New Features:**
- Improved AI voice quality
- Faster appointment booking
- Enhanced analytics dashboard

Click here to reactivate your account, or reply to schedule a quick call.

We're here to help {{practiceName}} thrive.

Best,
The DentalLeadGenius Team`,
    smsText: `{{practiceName}}: We miss you! Special offer: 50% off your first month back. Reply RESTART to learn more.`,
  },
];

const DEFAULT_CAMPAIGN: CampaignConfig = {
  id: "default-5day",
  name: "5-Day Onboarding Nurture",
  type: "5-day",
  templates: NURTURE_TEMPLATES.filter(t => t.day <= 5),
  active: true,
};

export interface NurtureState {
  leadId: number;
  campaignId: string;
  startedAt: Date;
  currentDay: number;
  lastSentAt: Date | null;
  completed: boolean;
  stopped: boolean;
}

const nurtureStates = new Map<number, NurtureState>();

function interpolateTemplate(template: string, data: Record<string, string>): string {
  let result = template;
  for (const [key, value] of Object.entries(data)) {
    result = result.replace(new RegExp(`{{${key}}}`, 'g'), value);
  }
  return result;
}

function getTemplateData(lead: Lead, stats?: Record<string, any>): Record<string, string> {
  const firstName = lead.contactPerson?.split(' ')[0] || "there";
  return {
    firstName,
    practiceName: lead.clinicName,
    city: lead.city,
    email: lead.email || "",
    phone: lead.phone || "",
    callsHandled: stats?.callsHandled?.toString() || "0",
    appointmentsBooked: stats?.appointmentsBooked?.toString() || "0",
    messagesTaken: stats?.messagesTaken?.toString() || "0",
    totalCalls: stats?.totalCalls?.toString() || "0",
    totalAppointments: stats?.totalAppointments?.toString() || "0",
    estimatedRevenue: stats?.estimatedRevenue || "$0",
    answerRate: stats?.answerRate?.toString() || "0",
    daysRemaining: stats?.daysRemaining?.toString() || "7",
  };
}

export function startNurtureCampaign(leadId: number, campaignId: string = "default-5day"): NurtureState {
  const state: NurtureState = {
    leadId,
    campaignId,
    startedAt: new Date(),
    currentDay: 0,
    lastSentAt: null,
    completed: false,
    stopped: false,
  };
  
  nurtureStates.set(leadId, state);
  log("info", "Nurture campaign started", { leadId, campaignId });
  
  return state;
}

export function stopNurtureCampaign(leadId: number): boolean {
  const state = nurtureStates.get(leadId);
  if (state) {
    state.stopped = true;
    log("info", "Nurture campaign stopped", { leadId });
    return true;
  }
  return false;
}

export function getNurtureState(leadId: number): NurtureState | undefined {
  return nurtureStates.get(leadId);
}

export function getAllNurtureStates(): NurtureState[] {
  return Array.from(nurtureStates.values());
}

export async function processNurtureCampaigns(): Promise<{
  processed: number;
  emailsSent: number;
  smsSent: number;
  errors: number;
}> {
  const result = {
    processed: 0,
    emailsSent: 0,
    smsSent: 0,
    errors: 0,
  };
  
  const now = new Date();
  
  for (const [leadId, state] of Array.from(nurtureStates.entries())) {
    if (state.stopped || state.completed) continue;
    
    try {
      const lead = await storage.getLead(leadId);
      if (!lead) {
        state.stopped = true;
        continue;
      }
      
      const daysSinceStart = Math.floor(
        (now.getTime() - state.startedAt.getTime()) / (1000 * 60 * 60 * 24)
      );
      
      const campaign = DEFAULT_CAMPAIGN;
      const templateForToday = campaign.templates.find(t => t.day === daysSinceStart);
      
      if (templateForToday && state.currentDay < daysSinceStart) {
        const templateData = getTemplateData(lead);
        
        const emailSubject = interpolateTemplate(templateForToday.subject, templateData);
        const emailBody = interpolateTemplate(templateForToday.body, templateData);
        
        log("info", "Sending nurture email", {
          leadId,
          day: daysSinceStart,
          subject: emailSubject.substring(0, 50),
        });
        
        result.emailsSent++;
        
        if (templateForToday.smsText && lead.phone) {
          const smsText = interpolateTemplate(templateForToday.smsText, templateData);
          log("info", "Sending nurture SMS", {
            leadId,
            day: daysSinceStart,
            text: smsText.substring(0, 50),
          });
          result.smsSent++;
        }
        
        state.currentDay = daysSinceStart;
        state.lastSentAt = now;
        
        if (daysSinceStart >= 5) {
          state.completed = true;
        }
      }
      
      result.processed++;
    } catch (error) {
      log("error", "Error processing nurture campaign", { leadId, error: String(error) });
      result.errors++;
    }
  }
  
  return result;
}

export function getAvailableCampaigns(): CampaignConfig[] {
  return [
    DEFAULT_CAMPAIGN,
    {
      id: "reactivation",
      name: "Reactivation Campaign",
      type: "reactivation",
      templates: NURTURE_TEMPLATES.filter(t => t.id === "reactivation"),
      active: true,
    },
  ];
}

export function getTemplates(): NurtureTemplate[] {
  return NURTURE_TEMPLATES;
}

function log(level: "info" | "warn" | "error", message: string, data?: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [NURTURE] [${level.toUpperCase()}]`;
  const dataStr = data ? ` ${JSON.stringify(data)}` : "";
  console.log(`${prefix} ${message}${dataStr}`);
}
