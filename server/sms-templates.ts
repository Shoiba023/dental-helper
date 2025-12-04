export interface SmsTemplate {
  id: string;
  name: string;
  category: "intro" | "reminder" | "followup" | "reactivation" | "confirmation";
  text: string;
  variables: string[];
}

export const SMS_TEMPLATES: SmsTemplate[] = [
  {
    id: "new-lead-intro",
    name: "New Lead Introduction",
    category: "intro",
    text: "Hi {{firstName}}! This is {{practiceName}} in {{city}}. We'd love to help you with your dental needs. Reply YES to schedule a free consultation or call us anytime!",
    variables: ["firstName", "practiceName", "city"],
  },
  {
    id: "demo-reminder-24h",
    name: "Demo Reminder (24 hours)",
    category: "reminder",
    text: "Reminder: Your DentalLeadGenius demo is tomorrow at {{time}}. We'll show you how AI can transform {{practiceName}}. Reply CONFIRM to confirm or RESCHEDULE to change.",
    variables: ["time", "practiceName"],
  },
  {
    id: "demo-reminder-1h",
    name: "Demo Reminder (1 hour)",
    category: "reminder",
    text: "{{firstName}}, your demo starts in 1 hour! Join here: {{zoomLink}}. Looking forward to showing you the future of dental practice management.",
    variables: ["firstName", "zoomLink"],
  },
  {
    id: "missed-you-followup",
    name: "We Missed You Follow-up",
    category: "followup",
    text: "Hi {{firstName}}, we missed you at your demo! No worries - reply with a time that works better, and we'll reschedule. Your AI receptionist is waiting!",
    variables: ["firstName"],
  },
  {
    id: "last-chance-reminder",
    name: "Last Chance Reminder",
    category: "followup",
    text: "{{firstName}}, last chance to try DentalLeadGenius free! Most practices recover $5K+ in missed calls monthly. Reply START to begin or PASS to opt out.",
    variables: ["firstName"],
  },
  {
    id: "appointment-confirmation",
    name: "Appointment Confirmation",
    category: "confirmation",
    text: "{{practiceName}}: Your appointment is confirmed for {{date}} at {{time}}. Reply C to confirm or R to reschedule. We look forward to seeing you!",
    variables: ["practiceName", "date", "time"],
  },
  {
    id: "appointment-reminder-24h",
    name: "Appointment Reminder (24h)",
    category: "reminder",
    text: "Reminder from {{practiceName}}: Your appointment is tomorrow at {{time}}. Reply C to confirm. Need to reschedule? Reply R or call us.",
    variables: ["practiceName", "time"],
  },
  {
    id: "appointment-reminder-2h",
    name: "Appointment Reminder (2h)",
    category: "reminder",
    text: "{{practiceName}} here! Just a friendly reminder - your appointment is in 2 hours at {{time}}. See you soon!",
    variables: ["practiceName", "time"],
  },
  {
    id: "no-show-followup",
    name: "No-Show Follow-up",
    category: "followup",
    text: "Hi {{firstName}}, we missed you at your appointment today! Life happens. Reply to reschedule - we've reserved a spot for you this week.",
    variables: ["firstName"],
  },
  {
    id: "reactivation-30day",
    name: "Reactivation (30 days)",
    category: "reactivation",
    text: "{{firstName}}, it's been a while! {{practiceName}} would love to see you again. Reply BOOK for a priority appointment slot this week.",
    variables: ["firstName", "practiceName"],
  },
  {
    id: "reactivation-90day",
    name: "Reactivation (90 days)",
    category: "reactivation",
    text: "{{firstName}}, we miss you at {{practiceName}}! It's been 3 months since your last visit. Ready for a checkup? Reply YES for our next available slot.",
    variables: ["firstName", "practiceName"],
  },
  {
    id: "review-request",
    name: "Review Request",
    category: "followup",
    text: "Thanks for visiting {{practiceName}}! We hope you had a great experience. Would you mind leaving us a quick review? {{reviewLink}}",
    variables: ["practiceName", "reviewLink"],
  },
];

export interface MessengerTemplate {
  id: string;
  name: string;
  category: "intro" | "reminder" | "followup" | "support";
  message: string;
  quickReplies?: string[];
}

export const MESSENGER_TEMPLATES: MessengerTemplate[] = [
  {
    id: "fb-welcome",
    name: "Facebook Welcome",
    category: "intro",
    message: "Hi {{firstName}}! 👋 Thanks for reaching out to {{practiceName}}. I'm your AI assistant and I'm here to help 24/7. What can I help you with today?",
    quickReplies: ["Book Appointment", "Hours & Location", "Services & Pricing", "Talk to Staff"],
  },
  {
    id: "fb-appointment-interest",
    name: "Appointment Interest",
    category: "intro",
    message: "Great! I'd love to help you schedule an appointment. 📅\n\nWhat type of visit are you looking for?",
    quickReplies: ["New Patient Exam", "Cleaning", "Emergency", "Cosmetic Consultation"],
  },
  {
    id: "fb-appointment-confirm",
    name: "Appointment Confirmation",
    category: "reminder",
    message: "Perfect! I've scheduled your {{appointmentType}} for:\n\n📅 {{date}}\n⏰ {{time}}\n📍 {{address}}\n\nYou'll receive a confirmation text. See you soon!",
    quickReplies: ["Confirm", "Reschedule", "Cancel"],
  },
  {
    id: "fb-hours-location",
    name: "Hours & Location",
    category: "support",
    message: "Here's our info! 🏥\n\n📍 {{address}}\n📞 {{phone}}\n\n⏰ Hours:\nMon-Fri: 8am-6pm\nSat: 9am-2pm\nSun: Closed\n\nNeed directions?",
    quickReplies: ["Get Directions", "Book Appointment", "Call Us"],
  },
  {
    id: "fb-human-handoff",
    name: "Human Handoff",
    category: "support",
    message: "I understand you'd like to speak with our team directly. Let me connect you! 🤝\n\nA team member will respond shortly. In the meantime, is there anything else I can help with?",
    quickReplies: ["I'll Wait", "Call Instead", "Leave Message"],
  },
  {
    id: "fb-missed-appointment",
    name: "Missed Appointment Follow-up",
    category: "followup",
    message: "Hi {{firstName}}! We missed you at your appointment today. 😕\n\nNo worries - life happens! Would you like to reschedule?",
    quickReplies: ["Reschedule Now", "Call Me", "Not Right Now"],
  },
  {
    id: "fb-reminder-24h",
    name: "Appointment Reminder (24h)",
    category: "reminder",
    message: "Hey {{firstName}}! 👋 Just a friendly reminder about your appointment tomorrow:\n\n📅 {{date}} at {{time}}\n📍 {{address}}\n\nSee you soon!",
    quickReplies: ["Confirm", "Reschedule", "Cancel"],
  },
];

export function interpolateSmsTemplate(
  template: SmsTemplate,
  data: Record<string, string>
): string {
  let result = template.text;
  for (const variable of template.variables) {
    const value = data[variable] || `{{${variable}}}`;
    result = result.replace(new RegExp(`{{${variable}}}`, 'g'), value);
  }
  return result;
}

export function interpolateMessengerTemplate(
  template: MessengerTemplate,
  data: Record<string, string>
): { message: string; quickReplies?: string[] } {
  let message = template.message;
  const placeholders = message.match(/{{(\w+)}}/g) || [];
  
  for (const placeholder of placeholders) {
    const key = placeholder.replace(/[{}]/g, '');
    const value = data[key] || placeholder;
    message = message.replace(placeholder, value);
  }
  
  return {
    message,
    quickReplies: template.quickReplies,
  };
}

export function getSmsTemplatesByCategory(category: SmsTemplate["category"]): SmsTemplate[] {
  return SMS_TEMPLATES.filter(t => t.category === category);
}

export function getMessengerTemplatesByCategory(category: MessengerTemplate["category"]): MessengerTemplate[] {
  return MESSENGER_TEMPLATES.filter(t => t.category === category);
}

export interface SmsProviderConfig {
  provider: "twilio" | "vonage" | "messagebird" | "mock";
  accountSid?: string;
  authToken?: string;
  fromNumber?: string;
}

export async function sendSms(
  config: SmsProviderConfig,
  to: string,
  message: string
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  log("info", "Sending SMS", { provider: config.provider, to: to.substring(0, 6) + "..." });
  
  switch (config.provider) {
    case "twilio":
      return { 
        success: false, 
        error: "Twilio integration not configured. Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN." 
      };
    
    case "vonage":
      return { 
        success: false, 
        error: "Vonage integration not configured. Set VONAGE_API_KEY and VONAGE_API_SECRET." 
      };
    
    case "messagebird":
      return { 
        success: false, 
        error: "MessageBird integration not configured. Set MESSAGEBIRD_API_KEY." 
      };
    
    case "mock":
    default:
      log("info", "Mock SMS sent", { to, message: message.substring(0, 50) });
      return { 
        success: true, 
        messageId: `mock-${Date.now()}` 
      };
  }
}

function log(level: "info" | "warn" | "error", message: string, data?: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [SMS] [${level.toUpperCase()}]`;
  const dataStr = data ? ` ${JSON.stringify(data)}` : "";
  console.log(`${prefix} ${message}${dataStr}`);
}
