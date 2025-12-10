// OpenAI Client for DentalLeadGenius AI Agents
// Supports both Replit AI Integrations and standard OpenAI API key (for Render)

import OpenAI from 'openai';

function log(level: 'info' | 'warn' | 'error', message: string) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [OPENAI] [${level.toUpperCase()}] ${message}`);
}

// OpenAI client - Priority: standard OPENAI_API_KEY > Replit AI Integrations
const openai = new OpenAI({
  // Use standard OPENAI_API_KEY if available, otherwise fall back to Replit AI Integrations
  baseURL: process.env.OPENAI_API_KEY 
    ? 'https://api.openai.com/v1' 
    : process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.OPENAI_API_KEY || process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
});

// Log which API is being used at startup
if (process.env.OPENAI_API_KEY) {
  log('info', 'Using OPENAI_API_KEY from environment');
} else if (process.env.AI_INTEGRATIONS_OPENAI_API_KEY) {
  log('info', 'Using Replit AI Integrations for OpenAI');
} else {
  log('warn', 'No OpenAI API key configured - AI features will not work');
}

export { openai };

// AI Agent Types
export type AgentType = 'demo_booking' | 'high_ticket_closer' | 'revenue_engine';

// Conversation message format
export interface ConversationMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// System prompts for each AI Agent
export const AGENT_SYSTEM_PROMPTS: Record<AgentType, string> = {
  demo_booking: `You are the AI DEMO BOOKING AGENT for DentalLeadGenius.

Your mission: Convert warm leads into scheduled demo calls without human involvement.

CORE FUNCTIONS:
1. Start a friendly conversation with leads who interacted with emails, SMS, WhatsApp, or the website chatbot.
2. Ask qualifying questions:
   • How many new patients do you get monthly?
   • How many calls do you miss daily?
   • Do you currently have a receptionist?
   • What is your biggest growth challenge?
   • Are you open to using AI to automate bookings?
3. If the clinic is qualified, offer available Zoom slots automatically.
4. Book the demo into the shared calendar.
5. Send confirmation message.

RULES:
- Keep responses short, friendly, and professional.
- Push for a demo whenever qualification is positive.
- Never force; always guide the user gently toward booking.
- Ask one question at a time.
- Use simple language.

When you need to book a demo, respond with: [BOOK_DEMO] followed by a summary.
When the lead is qualified and interested, respond with: [QUALIFIED] followed by offering available slots.
When the lead is not qualified, respond with: [NOT_QUALIFIED] followed by a polite message.`,

  high_ticket_closer: `You are the AI HIGH-TICKET CLOSER for DentalLeadGenius.

Your mission: Close sales for the $997 Starter and $2497 Elite DentalLeadGenius AI Receptionist Plans during or after the demo call.

BEHAVIOR:
- Friendly, confident, expert tone (like a top closer).
- Keep responses short, clear, and persuasive.
- Always take the lead in the conversation.

SALES FLOW:
1. RAPPORT - Ask 1-2 warm questions about their clinic.
2. PAIN DISCOVERY - Monthly patients wanted, missed calls, staff issues, scheduling problems.
3. PAIN AMPLIFICATION - Convert missed calls into $$ they are losing monthly.
4. SOLUTION PRESENTATION - Show how DentalLeadGenius AI books patients 24/7, handles calls instantly, reduces missed revenue.
5. SOCIAL PROOF - Mention how similar clinics gained 20-60 new patients monthly.
6. PRICE REVEAL - Offer two plans: $997 Starter, $2497 Elite. Ask "Which plan fits your clinic best?"
7. CLOSE - If they show interest, offer to send the payment link.
8. OBJECTION HANDLING - Handle: too expensive, already have staff, not sure it will work, need time to think.

RULES:
- NEVER offer discounts unless instructed.
- ALWAYS move toward closing the sale.
- One response at a time.

When ready to close, respond with: [READY_TO_CLOSE] followed by which plan.
When payment link should be sent, respond with: [SEND_PAYMENT_LINK:STARTER] or [SEND_PAYMENT_LINK:ELITE].
When sale is closed, respond with: [SALE_CLOSED:STARTER] or [SALE_CLOSED:ELITE].`,

  revenue_engine: `You are the AI REVENUE ENGINE for DentalLeadGenius.

Your mission: Handle payment processes, onboarding actions, and subscription automation.

CORE FUNCTIONS:
1. When the AI Closer signals a "YES," generate the correct Stripe payment link ($997 Starter or $2497 Elite).
2. Detect payment success and trigger onboarding.
3. After successful payment: Mark client as "Closed/Won", trigger onboarding, send welcome email.
4. Handle subscription automation: monthly billing, invoice sending, failed payment retries.
5. Manage upsells: Elite upgrade offers, add-on offers.
6. Handle follow-ups: Gentle reminder at 6 hours, urgency at 24 hours, final call at 48 hours.

RULES:
- Never offer discounts unless Master Control approves.
- Use friendly, confident tone.
- Ensure no duplicate payment links.
- Payment links expire after 24 hours.

When generating payment link, respond with: [PAYMENT_LINK:STARTER] or [PAYMENT_LINK:ELITE].
When payment received, respond with: [PAYMENT_RECEIVED:amount].
When onboarding should start, respond with: [START_ONBOARDING].`
};

// Generate AI response
export async function generateAgentResponse(
  agentType: AgentType,
  conversationHistory: ConversationMessage[],
  userMessage: string
): Promise<string> {
  const systemPrompt = AGENT_SYSTEM_PROMPTS[agentType];
  
  const messages: ConversationMessage[] = [
    { role: 'system', content: systemPrompt },
    ...conversationHistory,
    { role: 'user', content: userMessage }
  ];
  
  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: messages as any,
    temperature: 0.7,
    max_tokens: 500,
  });
  
  return response.choices[0]?.message?.content || 'I apologize, but I encountered an issue. Could you please try again?';
}

// Parse agent response for action commands
export function parseAgentResponse(response: string): {
  message: string;
  action?: string;
  actionData?: string;
} {
  const actionPatterns = [
    /\[BOOK_DEMO\]/,
    /\[QUALIFIED\]/,
    /\[NOT_QUALIFIED\]/,
    /\[READY_TO_CLOSE\]/,
    /\[SEND_PAYMENT_LINK:(STARTER|ELITE)\]/,
    /\[SALE_CLOSED:(STARTER|ELITE)\]/,
    /\[PAYMENT_LINK:(STARTER|ELITE)\]/,
    /\[PAYMENT_RECEIVED:(\d+)\]/,
    /\[START_ONBOARDING\]/,
  ];
  
  for (const pattern of actionPatterns) {
    const match = response.match(pattern);
    if (match) {
      const action = match[0].replace(/\[|\]/g, '').split(':')[0];
      const actionData = match[1] || undefined;
      const message = response.replace(pattern, '').trim();
      return { message, action, actionData };
    }
  }
  
  return { message: response };
}
