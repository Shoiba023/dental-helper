export interface Plan {
  id: string;
  name: string;
  price: number;
  interval: "month" | "year";
  features: string[];
  stripePriceId?: string;
}

export const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    price: 297,
    interval: "month",
    features: [
      "Up to 500 calls/month",
      "AI receptionist (business hours)",
      "Basic appointment scheduling",
      "Email notifications",
      "Standard support",
      "1 phone number",
    ],
    stripePriceId: undefined,
  },
  {
    id: "growth",
    name: "Growth",
    price: 597,
    interval: "month",
    features: [
      "Up to 2,000 calls/month",
      "24/7 AI receptionist",
      "Smart scheduling with calendar sync",
      "SMS & email follow-ups",
      "Priority support",
      "3 phone numbers",
      "Patient reactivation campaigns",
      "Analytics dashboard",
      "HIPAA compliance audit",
    ],
    stripePriceId: undefined,
  },
  {
    id: "elite",
    name: "Elite",
    price: 1297,
    interval: "month",
    features: [
      "Unlimited calls",
      "24/7 AI receptionist",
      "Advanced scheduling & routing",
      "Full automation suite",
      "Dedicated account manager",
      "Unlimited phone numbers",
      "Multi-location support",
      "Custom integrations",
      "White-label options",
      "SLA guarantee",
      "On-site training",
    ],
    stripePriceId: undefined,
  },
];

export interface Subscription {
  id: string;
  tenantId: string;
  planId: string;
  status: "active" | "trialing" | "past_due" | "canceled" | "paused";
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  stripeSubscriptionId?: string;
  stripeCustomerId?: string;
}

export interface CheckoutSession {
  id: string;
  tenantId: string;
  planId: string;
  url: string;
  expiresAt: Date;
}

const subscriptions = new Map<string, Subscription>();

export async function createCheckoutSession(
  planId: string,
  tenantId: string,
  successUrl: string,
  cancelUrl: string
): Promise<CheckoutSession> {
  const plan = PLANS.find(p => p.id === planId);
  if (!plan) {
    throw new Error(`Plan not found: ${planId}`);
  }

  log("info", "Creating checkout session", { planId, tenantId });

  const checkoutUrl = `/checkout/mock?plan=${planId}&tenant=${tenantId}`;
  
  return {
    id: `cs_mock_${Date.now()}`,
    tenantId,
    planId,
    url: checkoutUrl,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  };
}

export async function createSubscription(
  tenantId: string,
  planId: string,
  trialDays: number = 14
): Promise<Subscription> {
  const plan = PLANS.find(p => p.id === planId);
  if (!plan) {
    throw new Error(`Plan not found: ${planId}`);
  }

  const now = new Date();
  const trialEnd = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);
  
  const subscription: Subscription = {
    id: `sub_${Date.now()}`,
    tenantId,
    planId,
    status: trialDays > 0 ? "trialing" : "active",
    currentPeriodStart: now,
    currentPeriodEnd: trialEnd,
    cancelAtPeriodEnd: false,
  };

  subscriptions.set(tenantId, subscription);
  log("info", "Subscription created", { tenantId, planId, status: subscription.status });

  return subscription;
}

export async function getSubscription(tenantId: string): Promise<Subscription | null> {
  return subscriptions.get(tenantId) || null;
}

export async function cancelSubscription(
  tenantId: string,
  atPeriodEnd: boolean = true
): Promise<Subscription | null> {
  const subscription = subscriptions.get(tenantId);
  if (!subscription) {
    return null;
  }

  if (atPeriodEnd) {
    subscription.cancelAtPeriodEnd = true;
  } else {
    subscription.status = "canceled";
  }

  log("info", "Subscription canceled", { tenantId, atPeriodEnd });
  return subscription;
}

export async function updateSubscriptionPlan(
  tenantId: string,
  newPlanId: string
): Promise<Subscription | null> {
  const subscription = subscriptions.get(tenantId);
  if (!subscription) {
    return null;
  }

  const plan = PLANS.find(p => p.id === newPlanId);
  if (!plan) {
    throw new Error(`Plan not found: ${newPlanId}`);
  }

  subscription.planId = newPlanId;
  log("info", "Subscription plan updated", { tenantId, newPlanId });

  return subscription;
}

export interface WebhookEvent {
  id: string;
  type: string;
  data: Record<string, any>;
}

export async function handleWebhookEvent(event: WebhookEvent): Promise<void> {
  log("info", "Handling webhook event", { type: event.type, id: event.id });

  switch (event.type) {
    case "checkout.session.completed":
      break;
    
    case "customer.subscription.created":
      break;
    
    case "customer.subscription.updated":
      break;
    
    case "customer.subscription.deleted":
      break;
    
    case "invoice.paid":
      break;
    
    case "invoice.payment_failed":
      break;
    
    default:
      log("warn", "Unhandled webhook event type", { type: event.type });
  }
}

export function getPlan(planId: string): Plan | undefined {
  return PLANS.find(p => p.id === planId);
}

export function getAllPlans(): Plan[] {
  return PLANS;
}

export interface BillingPortalSession {
  url: string;
}

export async function createBillingPortalSession(
  tenantId: string,
  returnUrl: string
): Promise<BillingPortalSession> {
  log("info", "Creating billing portal session", { tenantId });

  return {
    url: `/billing/portal/mock?tenant=${tenantId}&return=${encodeURIComponent(returnUrl)}`,
  };
}

function log(level: "info" | "warn" | "error", message: string, data?: Record<string, any>): void {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [BILLING] [${level.toUpperCase()}]`;
  const dataStr = data ? ` ${JSON.stringify(data)}` : "";
  console.log(`${prefix} ${message}${dataStr}`);
}
