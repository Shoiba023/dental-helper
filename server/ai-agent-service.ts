// AI Agent Service for DentalLeadGenius
// Handles Demo Booking, High-Ticket Closer, and Revenue Engine agents

import { storage } from './storage';
import { aiStorage } from './ai-storage';
import { generateAgentResponse, parseAgentResponse, type AgentType, type ConversationMessage } from './openaiClient';
import { getAvailableSlots, bookDemoSlot } from './calendarClient';
import { getUncachableStripeClient, PLAN_CONFIGS, createPaymentLink as createStripePaymentLink, createCheckoutSession as createStripeCheckout } from './stripeClient';
import type { SubscriptionPlan, BillingType } from '@shared/schema';
import type { Lead, Conversation, DemoBooking, SalesPipeline, PaymentTracking } from '@shared/schema';

// Logging helper
function log(message: string, level: 'info' | 'warn' | 'error' = 'info') {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [AI-AGENT] [${level.toUpperCase()}] ${message}`);
}

// ============================================
// AI DEMO BOOKING AGENT
// ============================================

export class DemoBookingAgent {
  private agentType: AgentType = 'demo_booking';

  async startConversation(leadId: number): Promise<Conversation> {
    const lead = await storage.getLead(leadId);
    if (!lead) throw new Error('Lead not found');

    const conversation = await aiStorage.createConversation({
      leadId,
      agentType: this.agentType,
      channel: 'web',
      status: 'active',
      messages: JSON.stringify([]),
      qualificationStatus: 'pending',
    });

    log(`Started demo booking conversation for lead ${leadId} (${lead.clinicName})`);
    return conversation;
  }

  async processMessage(conversationId: number, userMessage: string): Promise<{
    response: string;
    action?: string;
    availableSlots?: { date: string; time: string; dateTime: string }[];
    bookingConfirmed?: boolean;
  }> {
    const conversation = await aiStorage.getConversation(conversationId);
    if (!conversation) throw new Error('Conversation not found');

    const lead = await storage.getLead(conversation.leadId);
    if (!lead) throw new Error('Lead not found');

    // Parse existing messages
    const messages: ConversationMessage[] = JSON.parse(conversation.messages || '[]');
    
    // Generate AI response
    const aiResponse = await generateAgentResponse(this.agentType, messages, userMessage);
    const { message, action, actionData } = parseAgentResponse(aiResponse);

    // Add messages to history
    messages.push({ role: 'user', content: userMessage });
    messages.push({ role: 'assistant', content: message });

    let availableSlots;
    let bookingConfirmed = false;

    // Handle actions
    if (action === 'QUALIFIED') {
      // Get available demo slots
      availableSlots = await getAvailableSlots(7);
      await aiStorage.updateConversation(conversationId, {
        qualificationStatus: 'qualified',
      });
      log(`Lead ${lead.id} qualified for demo booking`);
    } else if (action === 'BOOK_DEMO') {
      // Update qualification status
      await aiStorage.updateConversation(conversationId, {
        qualificationStatus: 'qualified',
      });
    } else if (action === 'NOT_QUALIFIED') {
      await aiStorage.updateConversation(conversationId, {
        qualificationStatus: 'not_qualified',
        status: 'completed',
        endedAt: new Date(),
      });
      log(`Lead ${lead.id} not qualified`);
    }

    // Update conversation
    await aiStorage.updateConversation(conversationId, {
      messages: JSON.stringify(messages),
      messageCount: messages.length,
      lastMessageAt: new Date(),
    });

    return { response: message, action, availableSlots, bookingConfirmed };
  }

  async bookDemo(conversationId: number, selectedSlot: string): Promise<DemoBooking> {
    const conversation = await aiStorage.getConversation(conversationId);
    if (!conversation) throw new Error('Conversation not found');

    const lead = await storage.getLead(conversation.leadId);
    if (!lead) throw new Error('Lead not found');

    // Book the slot in Google Calendar
    const { eventId, eventLink } = await bookDemoSlot(
      selectedSlot,
      lead.clinicName,
      lead.email || '',
      lead.phone || undefined
    );

    // Create demo booking record
    const booking = await aiStorage.createDemoBooking({
      leadId: lead.id,
      conversationId,
      clinicName: lead.clinicName,
      contactName: lead.contactPerson || undefined,
      contactEmail: lead.email || '',
      contactPhone: lead.phone || undefined,
      scheduledAt: new Date(selectedSlot),
      duration: 30,
      calendarEventId: eventId,
      meetingLink: eventLink,
      status: 'scheduled',
    });

    // Update conversation
    await aiStorage.updateConversation(conversationId, {
      status: 'completed',
      endedAt: new Date(),
    });

    // Update lead status
    await storage.updateLead({ id: lead.id, status: 'qualified' });

    log(`Demo booked for ${lead.clinicName} at ${selectedSlot}`);

    return booking;
  }
}

// ============================================
// AI HIGH-TICKET CLOSER
// ============================================

export class HighTicketCloserAgent {
  private agentType: AgentType = 'high_ticket_closer';

  async startSalesConversation(leadId: number, demoBookingId?: number): Promise<Conversation> {
    const lead = await storage.getLead(leadId);
    if (!lead) throw new Error('Lead not found');

    // Create or get sales pipeline entry
    let salesEntry = await aiStorage.getSalesPipelineByLeadId(leadId);
    if (!salesEntry) {
      salesEntry = await aiStorage.createSalesPipeline({
        leadId,
        clinicName: lead.clinicName,
        contactEmail: lead.email || '',
        stage: demoBookingId ? 'demo_completed' : 'lead',
      });
    }

    const conversation = await aiStorage.createConversation({
      leadId,
      agentType: this.agentType,
      channel: 'web',
      status: 'active',
      messages: JSON.stringify([]),
      qualificationStatus: 'pending',
    });

    log(`Started sales conversation for lead ${leadId} (${lead.clinicName})`);
    return conversation;
  }

  async processMessage(conversationId: number, userMessage: string): Promise<{
    response: string;
    action?: string;
    plan?: SubscriptionPlan;
    billingType?: BillingType;
    paymentLink?: string;
  }> {
    const conversation = await aiStorage.getConversation(conversationId);
    if (!conversation) throw new Error('Conversation not found');

    const lead = await storage.getLead(conversation.leadId);
    if (!lead) throw new Error('Lead not found');

    // Parse existing messages
    const messages: ConversationMessage[] = JSON.parse(conversation.messages || '[]');
    
    // Generate AI response
    const aiResponse = await generateAgentResponse(this.agentType, messages, userMessage);
    const { message, action, actionData } = parseAgentResponse(aiResponse);

    // Add messages to history
    messages.push({ role: 'user', content: userMessage });
    messages.push({ role: 'assistant', content: message });

    let paymentLink;
    let plan: SubscriptionPlan | undefined;
    let billingType: BillingType = 'lifetime';

    // Handle actions
    if (action === 'SEND_PAYMENT_LINK' || action === 'SALE_CLOSED') {
      // Parse plan and billing type from action data (e.g., "elite_monthly" or "starter_lifetime")
      const planParts = actionData?.toLowerCase().split('_') || ['starter'];
      const planName = planParts.slice(0, planParts.length === 3 ? 2 : 1).join('_');
      const billing = planParts[planParts.length - 1];
      
      // Map to valid plan
      const validPlans: SubscriptionPlan[] = ['starter', 'pro', 'elite', 'elite_premium'];
      plan = validPlans.includes(planName as SubscriptionPlan) 
        ? planName as SubscriptionPlan 
        : 'starter';
      
      // Map to valid billing type
      billingType = (billing === 'monthly' ? 'monthly' : 'lifetime') as BillingType;
      
      // Generate payment link via Revenue Engine
      const revenueEngine = new RevenueEngineAgent();
      const payment = await revenueEngine.createPaymentLink(
        conversation.leadId,
        plan || 'starter',
        billingType
      );
      paymentLink = payment.paymentLinkUrl || undefined;

      // Update sales pipeline
      const salesEntry = await aiStorage.getSalesPipelineByLeadId(conversation.leadId);
      if (salesEntry) {
        await aiStorage.updateSalesPipeline(salesEntry.id, {
          stage: action === 'SALE_CLOSED' ? 'closed_won' : 'negotiation',
          plan,
          dealValue: plan === 'elite' ? 249700 : 99700,
          closingAttempts: (salesEntry.closingAttempts || 0) + 1,
        });
      }

      log(`${action === 'SALE_CLOSED' ? 'Sale closed' : 'Payment link sent'} for ${lead.clinicName} - ${plan} plan`);
    } else if (action === 'READY_TO_CLOSE') {
      const salesEntry = await aiStorage.getSalesPipelineByLeadId(conversation.leadId);
      if (salesEntry) {
        await aiStorage.updateSalesPipeline(salesEntry.id, {
          stage: 'proposal_sent',
          closingAttempts: (salesEntry.closingAttempts || 0) + 1,
        });
      }
    }

    // Update conversation
    await aiStorage.updateConversation(conversationId, {
      messages: JSON.stringify(messages),
      messageCount: messages.length,
      lastMessageAt: new Date(),
    });

    return { response: message, action, plan, paymentLink };
  }

  async updatePainPoints(leadId: number, painPoints: {
    missedCallsPerDay?: number;
    currentPatientCount?: number;
    desiredPatientCount?: number;
    hasReceptionist?: string;
    biggestChallenge?: string;
  }): Promise<void> {
    const salesEntry = await aiStorage.getSalesPipelineByLeadId(leadId);
    if (salesEntry) {
      await aiStorage.updateSalesPipeline(salesEntry.id, painPoints);
    }
  }
}

// ============================================
// AI REVENUE ENGINE
// ============================================

export class RevenueEngineAgent {
  private agentType: AgentType = 'revenue_engine';

  async createPaymentLink(
    leadId: number, 
    plan: SubscriptionPlan = 'starter', 
    billingType: BillingType = 'lifetime'
  ): Promise<PaymentTracking> {
    const lead = await storage.getLead(leadId);
    if (!lead) throw new Error('Lead not found');

    // Map plan to PLAN_CONFIGS key
    const planKeyMap: Record<SubscriptionPlan, string> = {
      'starter': 'STARTER',
      'pro': 'PRO', 
      'elite': 'ELITE',
      'elite_premium': 'ELITE_PREMIUM',
    };
    const planKey = planKeyMap[plan];
    const planConfig = PLAN_CONFIGS[planKey];
    
    if (!planConfig) {
      throw new Error(`Invalid plan: ${plan}`);
    }

    // Get amount based on billing type
    const amount = billingType === 'monthly' 
      ? planConfig.monthlyPrice * 100 // Convert to cents
      : planConfig.lifetimePrice * 100;

    // Create Stripe payment link using the helper function
    const paymentLinkResult = await createStripePaymentLink(planKey.toLowerCase(), billingType, {
      leadId: leadId.toString(),
      clinicName: lead.clinicName,
      plan,
      billingType,
    });

    // Get sales pipeline entry
    const salesEntry = await aiStorage.getSalesPipelineByLeadId(leadId);

    // Create payment tracking record
    const payment = await aiStorage.createPaymentTracking({
      leadId,
      salesPipelineId: salesEntry?.id,
      clinicName: lead.clinicName,
      plan,
      billingType,
      amount,
      currency: 'usd',
      paymentLinkId: paymentLinkResult.id,
      paymentLinkUrl: paymentLinkResult.url,
      paymentLinkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
    });

    log(`Payment link created for ${lead.clinicName} - ${planConfig.name} (${billingType}): ${paymentLinkResult.url}`);

    return payment;
  }

  async handlePaymentSuccess(paymentIntentId: string, customerId: string, subscriptionId: string): Promise<void> {
    // Find payment by Stripe payment intent
    const payment = await aiStorage.getPaymentByStripeId(paymentIntentId);
    if (!payment) {
      log(`Payment not found for intent ${paymentIntentId}`, 'warn');
      return;
    }

    // Update payment status
    await aiStorage.updatePaymentTracking(payment.id, {
      status: 'paid',
      stripePaymentIntentId: paymentIntentId,
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscriptionId,
      paidAt: new Date(),
    });

    // Update sales pipeline
    if (payment.salesPipelineId) {
      await aiStorage.updateSalesPipeline(payment.salesPipelineId, {
        stage: 'closed_won',
        closedAt: new Date(),
        closedReason: 'Payment received',
      });
    }

    // Start onboarding
    await this.startOnboarding(payment.leadId, payment.id, payment.plan as SubscriptionPlan);

    log(`Payment received for ${payment.clinicName} - ${payment.plan} plan. Onboarding started.`);
  }

  async startOnboarding(leadId: number, paymentId: number, plan: SubscriptionPlan): Promise<void> {
    const lead = await storage.getLead(leadId);
    if (!lead) throw new Error('Lead not found');

    // Create onboarding record
    const onboarding = await aiStorage.createClientOnboarding({
      leadId,
      paymentId,
      clinicName: lead.clinicName,
      contactEmail: lead.email || '',
      plan,
    });

    // TODO: Send welcome email
    // TODO: Create AI receptionist instance
    // TODO: Send setup checklist

    // Schedule upsells
    if (plan === 'starter') {
      // Elite upgrade offer at day 7
      await aiStorage.createUpsellTracking({
        leadId,
        clientOnboardingId: onboarding.id,
        clinicName: lead.clinicName,
        currentPlan: 'starter',
        targetPlan: 'elite',
        triggerDay: 7,
      });
    }

    // Automation booster at day 7
    await aiStorage.createUpsellTracking({
      leadId,
      clientOnboardingId: onboarding.id,
      clinicName: lead.clinicName,
      currentPlan: plan,
      targetPlan: 'automation_booster',
      triggerDay: 7,
    });

    // Patient reactivation at day 14
    await aiStorage.createUpsellTracking({
      leadId,
      clientOnboardingId: onboarding.id,
      clinicName: lead.clinicName,
      currentPlan: plan,
      targetPlan: 'patient_reactivation',
      triggerDay: 14,
    });

    log(`Onboarding started for ${lead.clinicName}. Upsells scheduled.`);
  }

  async sendPaymentReminder(paymentId: number, reminderType: '6h' | '24h' | '48h'): Promise<void> {
    const payment = await aiStorage.getPaymentTracking(paymentId);
    if (!payment || payment.status !== 'pending') return;

    // Check if already sent
    const field = `reminder${reminderType}Sent` as keyof PaymentTracking;
    if (payment[field] === 'true') return;

    // TODO: Send reminder via email/SMS

    // Mark as sent
    await aiStorage.updatePaymentTracking(paymentId, {
      [`reminder${reminderType}Sent`]: 'true',
    } as any);

    log(`Payment reminder ${reminderType} sent for ${payment.clinicName}`);
  }
}

// ============================================
// REMINDER SCHEDULER
// ============================================

export class ReminderScheduler {
  private isRunning = false;
  private intervalId: NodeJS.Timeout | null = null;

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;

    log('Reminder Scheduler started');

    // Run every 5 minutes
    this.intervalId = setInterval(() => this.processReminders(), 5 * 60 * 1000);
    
    // Run immediately
    this.processReminders();
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isRunning = false;
    log('Reminder Scheduler stopped');
  }

  private async processReminders(): Promise<void> {
    try {
      await this.processDemoReminders();
      await this.processPaymentReminders();
    } catch (error: any) {
      log(`Reminder processing error: ${error.message}`, 'error');
    }
  }

  private async processDemoReminders(): Promise<void> {
    const upcomingDemos = await aiStorage.getUpcomingDemos();
    const now = new Date();

    for (const demo of upcomingDemos) {
      const scheduledTime = new Date(demo.scheduledAt);
      const hoursUntil = (scheduledTime.getTime() - now.getTime()) / (1000 * 60 * 60);

      // 24 hour reminder
      if (hoursUntil <= 24 && hoursUntil > 1 && demo.reminder24hSent !== 'true') {
        // TODO: Send reminder
        await aiStorage.updateDemoBooking(demo.id, { reminder24hSent: 'true' });
        log(`24h reminder sent for demo ${demo.id}`);
      }

      // 1 hour reminder
      if (hoursUntil <= 1 && hoursUntil > 0.17 && demo.reminder1hSent !== 'true') {
        // TODO: Send reminder
        await aiStorage.updateDemoBooking(demo.id, { reminder1hSent: 'true' });
        log(`1h reminder sent for demo ${demo.id}`);
      }

      // 10 minute reminder
      if (hoursUntil <= 0.17 && hoursUntil > 0 && demo.reminder10mSent !== 'true') {
        // TODO: Send reminder
        await aiStorage.updateDemoBooking(demo.id, { reminder10mSent: 'true' });
        log(`10m reminder sent for demo ${demo.id}`);
      }
    }
  }

  private async processPaymentReminders(): Promise<void> {
    const pendingPayments = await aiStorage.getPendingPayments();
    const now = new Date();
    const revenueEngine = new RevenueEngineAgent();

    for (const payment of pendingPayments) {
      const createdAt = new Date(payment.createdAt);
      const hoursSinceCreation = (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60);

      // 6 hour reminder
      if (hoursSinceCreation >= 6 && hoursSinceCreation < 24) {
        await revenueEngine.sendPaymentReminder(payment.id, '6h');
      }

      // 24 hour reminder
      if (hoursSinceCreation >= 24 && hoursSinceCreation < 48) {
        await revenueEngine.sendPaymentReminder(payment.id, '24h');
      }

      // 48 hour reminder (final)
      if (hoursSinceCreation >= 48) {
        await revenueEngine.sendPaymentReminder(payment.id, '48h');
        
        // Mark as expired if over 48 hours
        if (payment.paymentLinkExpiresAt && new Date(payment.paymentLinkExpiresAt) < now) {
          await aiStorage.updatePaymentTracking(payment.id, { status: 'expired' });
        }
      }
    }
  }
}

// Export singleton instances
export const demoBookingAgent = new DemoBookingAgent();
export const highTicketCloserAgent = new HighTicketCloserAgent();
export const revenueEngineAgent = new RevenueEngineAgent();
export const reminderScheduler = new ReminderScheduler();

// Start reminder scheduler
export function startAIAgentScheduler(): void {
  log('Starting AI Agent System...');
  reminderScheduler.start();
  log('AI Agent System activated');
}
