// AI Agent Database Storage Layer
// Uses PostgreSQL via Drizzle for reliable, scalable storage

import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { eq, and, lt, gte, desc } from 'drizzle-orm';
import ws from 'ws';
import {
  conversations,
  demoBookings,
  salesPipeline,
  paymentTracking,
  clientOnboarding,
  upsellTracking,
  type Conversation,
  type InsertConversation,
  type DemoBooking,
  type InsertDemoBooking,
  type SalesPipeline,
  type InsertSalesPipeline,
  type PaymentTracking,
  type InsertPaymentTracking,
  type ClientOnboarding,
  type InsertClientOnboarding,
  type UpsellTracking,
  type InsertUpsellTracking,
} from '@shared/schema';

// Configure WebSocket for Neon serverless
neonConfig.webSocketConstructor = ws;

// Database connection
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);

// Logging helper
function log(message: string, level: 'info' | 'warn' | 'error' = 'info') {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [AI-STORAGE] [${level.toUpperCase()}] ${message}`);
}

// ============================================
// CONVERSATIONS
// ============================================

export async function createConversation(data: InsertConversation): Promise<Conversation> {
  const [conversation] = await db.insert(conversations).values({
    ...data,
    startedAt: new Date(),
    lastMessageAt: new Date(),
    messageCount: 0,
  }).returning();
  log(`Created conversation ${conversation.id} for lead ${data.leadId}`);
  return conversation;
}

export async function getConversation(id: number): Promise<Conversation | null> {
  const [conversation] = await db.select().from(conversations).where(eq(conversations.id, id));
  return conversation || null;
}

export async function updateConversation(id: number, updates: Partial<Conversation>): Promise<Conversation | null> {
  const [conversation] = await db.update(conversations)
    .set(updates)
    .where(eq(conversations.id, id))
    .returning();
  return conversation || null;
}

export async function getActiveConversations(leadId?: number): Promise<Conversation[]> {
  if (leadId) {
    return db.select().from(conversations)
      .where(and(eq(conversations.leadId, leadId), eq(conversations.status, 'active')));
  }
  return db.select().from(conversations).where(eq(conversations.status, 'active'));
}

// ============================================
// DEMO BOOKINGS
// ============================================

export async function createDemoBooking(data: InsertDemoBooking): Promise<DemoBooking> {
  const [booking] = await db.insert(demoBookings).values({
    ...data,
    createdAt: new Date(),
  }).returning();
  log(`Created demo booking ${booking.id} for ${data.clinicName}`);
  return booking;
}

export async function getDemoBooking(id: number): Promise<DemoBooking | null> {
  const [booking] = await db.select().from(demoBookings).where(eq(demoBookings.id, id));
  return booking || null;
}

export async function updateDemoBooking(id: number, updates: Partial<DemoBooking>): Promise<DemoBooking | null> {
  const [booking] = await db.update(demoBookings)
    .set(updates)
    .where(eq(demoBookings.id, id))
    .returning();
  return booking || null;
}

export async function getUpcomingDemos(): Promise<DemoBooking[]> {
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  
  return db.select().from(demoBookings)
    .where(and(
      eq(demoBookings.status, 'scheduled'),
      gte(demoBookings.scheduledAt, now),
      lt(demoBookings.scheduledAt, tomorrow)
    ))
    .orderBy(demoBookings.scheduledAt);
}

// ============================================
// SALES PIPELINE
// ============================================

export async function createSalesPipeline(data: InsertSalesPipeline): Promise<SalesPipeline> {
  const [sale] = await db.insert(salesPipeline).values({
    ...data,
    createdAt: new Date(),
    updatedAt: new Date(),
  }).returning();
  log(`Created sales entry ${sale.id} for ${data.clinicName}`);
  return sale;
}

export async function getSalesPipeline(id: number): Promise<SalesPipeline | null> {
  const [sale] = await db.select().from(salesPipeline).where(eq(salesPipeline.id, id));
  return sale || null;
}

export async function getSalesPipelineByLeadId(leadId: number): Promise<SalesPipeline | null> {
  const [sale] = await db.select().from(salesPipeline)
    .where(eq(salesPipeline.leadId, leadId))
    .orderBy(desc(salesPipeline.createdAt));
  return sale || null;
}

export async function updateSalesPipeline(id: number, updates: Partial<SalesPipeline>): Promise<SalesPipeline | null> {
  const [sale] = await db.update(salesPipeline)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(salesPipeline.id, id))
    .returning();
  return sale || null;
}

export async function getSalesByStage(stage: string): Promise<SalesPipeline[]> {
  return db.select().from(salesPipeline)
    .where(eq(salesPipeline.stage, stage))
    .orderBy(desc(salesPipeline.createdAt));
}

// ============================================
// PAYMENT TRACKING
// ============================================

export async function createPaymentTracking(data: InsertPaymentTracking): Promise<PaymentTracking> {
  const [payment] = await db.insert(paymentTracking).values({
    ...data,
    status: 'pending',
    createdAt: new Date(),
  }).returning();
  log(`Created payment tracking ${payment.id} for ${data.clinicName} - ${data.plan} plan`);
  return payment;
}

export async function getPaymentTracking(id: number): Promise<PaymentTracking | null> {
  const [payment] = await db.select().from(paymentTracking).where(eq(paymentTracking.id, id));
  return payment || null;
}

export async function getPaymentByStripeId(stripePaymentIntentId: string): Promise<PaymentTracking | null> {
  const [payment] = await db.select().from(paymentTracking)
    .where(eq(paymentTracking.stripePaymentIntentId, stripePaymentIntentId));
  return payment || null;
}

export async function getPaymentByLinkId(paymentLinkId: string): Promise<PaymentTracking | null> {
  const [payment] = await db.select().from(paymentTracking)
    .where(eq(paymentTracking.paymentLinkId, paymentLinkId));
  return payment || null;
}

export async function updatePaymentTracking(id: number, updates: Partial<PaymentTracking>): Promise<PaymentTracking | null> {
  const [payment] = await db.update(paymentTracking)
    .set(updates)
    .where(eq(paymentTracking.id, id))
    .returning();
  return payment || null;
}

export async function getPendingPayments(): Promise<PaymentTracking[]> {
  return db.select().from(paymentTracking)
    .where(eq(paymentTracking.status, 'pending'))
    .orderBy(paymentTracking.createdAt);
}

// ============================================
// CLIENT ONBOARDING
// ============================================

export async function createClientOnboarding(data: InsertClientOnboarding): Promise<ClientOnboarding> {
  const [onboarding] = await db.insert(clientOnboarding).values({
    ...data,
    status: 'pending',
    startedAt: new Date(),
  }).returning();
  log(`Created onboarding ${onboarding.id} for ${data.clinicName}`);
  return onboarding;
}

export async function getClientOnboarding(id: number): Promise<ClientOnboarding | null> {
  const [onboarding] = await db.select().from(clientOnboarding).where(eq(clientOnboarding.id, id));
  return onboarding || null;
}

export async function getOnboardingByLeadId(leadId: number): Promise<ClientOnboarding | null> {
  const [onboarding] = await db.select().from(clientOnboarding)
    .where(eq(clientOnboarding.leadId, leadId))
    .orderBy(desc(clientOnboarding.startedAt));
  return onboarding || null;
}

export async function updateClientOnboarding(id: number, updates: Partial<ClientOnboarding>): Promise<ClientOnboarding | null> {
  const [onboarding] = await db.update(clientOnboarding)
    .set({ ...updates, lastActivityAt: new Date() })
    .where(eq(clientOnboarding.id, id))
    .returning();
  return onboarding || null;
}

// ============================================
// UPSELL TRACKING
// ============================================

export async function createUpsellTracking(data: InsertUpsellTracking): Promise<UpsellTracking> {
  const [upsell] = await db.insert(upsellTracking).values({
    ...data,
    status: 'scheduled',
    createdAt: new Date(),
  }).returning();
  log(`Created upsell ${upsell.id} for ${data.clinicName} - ${data.targetPlan}`);
  return upsell;
}

export async function getUpsellTracking(id: number): Promise<UpsellTracking | null> {
  const [upsell] = await db.select().from(upsellTracking).where(eq(upsellTracking.id, id));
  return upsell || null;
}

export async function updateUpsellTracking(id: number, updates: Partial<UpsellTracking>): Promise<UpsellTracking | null> {
  const [upsell] = await db.update(upsellTracking)
    .set(updates)
    .where(eq(upsellTracking.id, id))
    .returning();
  return upsell || null;
}

export async function getScheduledUpsells(): Promise<UpsellTracking[]> {
  return db.select().from(upsellTracking)
    .where(eq(upsellTracking.status, 'scheduled'))
    .orderBy(upsellTracking.createdAt);
}

// ============================================
// DASHBOARD STATS
// ============================================

export interface AIAgentStats {
  totalConversations: number;
  activeConversations: number;
  demoBookings: {
    total: number;
    scheduled: number;
    completed: number;
    cancelled: number;
  };
  salesPipeline: {
    total: number;
    byStage: Record<string, number>;
    totalRevenue: number;
    closedWon: number;
    closedLost: number;
  };
  payments: {
    total: number;
    pending: number;
    paid: number;
    failed: number;
    totalRevenue: number;
  };
  onboarding: {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
  };
}

export async function getAIAgentStats(): Promise<AIAgentStats> {
  const [
    allConversations,
    activeConvs,
    allDemos,
    allSales,
    allPayments,
    allOnboarding,
  ] = await Promise.all([
    db.select().from(conversations),
    db.select().from(conversations).where(eq(conversations.status, 'active')),
    db.select().from(demoBookings),
    db.select().from(salesPipeline),
    db.select().from(paymentTracking),
    db.select().from(clientOnboarding),
  ]);

  // Calculate sales by stage
  const salesByStage: Record<string, number> = {};
  let totalRevenue = 0;
  let closedWon = 0;
  let closedLost = 0;
  
  for (const sale of allSales) {
    salesByStage[sale.stage] = (salesByStage[sale.stage] || 0) + 1;
    if (sale.stage === 'closed_won') {
      closedWon++;
      totalRevenue += sale.dealValue || 0;
    } else if (sale.stage === 'closed_lost') {
      closedLost++;
    }
  }

  // Calculate payment stats
  let paymentRevenue = 0;
  let pendingPayments = 0;
  let paidPayments = 0;
  let failedPayments = 0;
  
  for (const payment of allPayments) {
    if (payment.status === 'pending') pendingPayments++;
    else if (payment.status === 'paid') {
      paidPayments++;
      paymentRevenue += payment.amount;
    }
    else if (payment.status === 'failed') failedPayments++;
  }

  return {
    totalConversations: allConversations.length,
    activeConversations: activeConvs.length,
    demoBookings: {
      total: allDemos.length,
      scheduled: allDemos.filter(d => d.status === 'scheduled').length,
      completed: allDemos.filter(d => d.status === 'completed').length,
      cancelled: allDemos.filter(d => d.status === 'cancelled').length,
    },
    salesPipeline: {
      total: allSales.length,
      byStage: salesByStage,
      totalRevenue: totalRevenue / 100, // Convert cents to dollars
      closedWon,
      closedLost,
    },
    payments: {
      total: allPayments.length,
      pending: pendingPayments,
      paid: paidPayments,
      failed: failedPayments,
      totalRevenue: paymentRevenue / 100, // Convert cents to dollars
    },
    onboarding: {
      total: allOnboarding.length,
      pending: allOnboarding.filter(o => o.status === 'pending').length,
      inProgress: allOnboarding.filter(o => o.status === 'in_progress').length,
      completed: allOnboarding.filter(o => o.status === 'completed').length,
    },
  };
}

export const aiStorage = {
  // Conversations
  createConversation,
  getConversation,
  updateConversation,
  getActiveConversations,
  
  // Demo Bookings
  createDemoBooking,
  getDemoBooking,
  updateDemoBooking,
  getUpcomingDemos,
  
  // Sales Pipeline
  createSalesPipeline,
  getSalesPipeline,
  getSalesPipelineByLeadId,
  updateSalesPipeline,
  getSalesByStage,
  
  // Payment Tracking
  createPaymentTracking,
  getPaymentTracking,
  getPaymentByStripeId,
  getPaymentByLinkId,
  updatePaymentTracking,
  getPendingPayments,
  
  // Client Onboarding
  createClientOnboarding,
  getClientOnboarding,
  getOnboardingByLeadId,
  updateClientOnboarding,
  
  // Upsell Tracking
  createUpsellTracking,
  getUpsellTracking,
  updateUpsellTracking,
  getScheduledUpsells,
  
  // Stats
  getAIAgentStats,
};
