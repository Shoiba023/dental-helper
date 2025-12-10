// Stripe Client for DentalLeadGenius AI Revenue Engine
// Supports both Replit Connector (when available) and standard env vars (for Render/production)

import Stripe from 'stripe';

let connectionSettings: any;
let credentialsCache: { publishableKey: string; secretKey: string } | null = null;

function log(level: 'info' | 'warn' | 'error', message: string) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [STRIPE] [${level.toUpperCase()}] ${message}`);
}

// Check if running on Replit with connector support
function isReplitEnvironment(): boolean {
  return !!(process.env.REPLIT_CONNECTORS_HOSTNAME && (process.env.REPL_IDENTITY || process.env.WEB_REPL_RENEWAL));
}

// Get the base URL for redirects (supports Render, Replit, and custom domains)
function getAppBaseUrl(): string {
  // Priority 1: Explicit APP_URL for Render/production
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/$/, ''); // Remove trailing slash
  }
  // Priority 2: Replit domain
  if (process.env.REPLIT_DOMAINS) {
    return `https://${process.env.REPLIT_DOMAINS.split(',')[0]}`;
  }
  // Priority 3: Default to localhost for development
  return `http://localhost:${process.env.PORT || 5000}`;
}

async function getCredentials() {
  if (credentialsCache) {
    return credentialsCache;
  }

  // PRIORITY 1: Standard environment variables (for Render/production)
  if (process.env.STRIPE_SECRET_KEY) {
    const keyType = process.env.STRIPE_SECRET_KEY.startsWith('sk_test_') ? 'TEST' : 'LIVE';
    log('info', `Using STRIPE_SECRET_KEY from environment (${keyType} mode)`);
    
    credentialsCache = {
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '',
      secretKey: process.env.STRIPE_SECRET_KEY,
    };
    return credentialsCache;
  }

  // PRIORITY 2: Replit Connector (when available)
  if (isReplitEnvironment()) {
    const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
    const xReplitToken = process.env.REPL_IDENTITY
      ? 'repl ' + process.env.REPL_IDENTITY
      : process.env.WEB_REPL_RENEWAL
        ? 'depl ' + process.env.WEB_REPL_RENEWAL
        : null;

    if (!xReplitToken) {
      throw new Error('Stripe not configured: Set STRIPE_SECRET_KEY environment variable');
    }

    const connectorName = 'stripe';
    const isProduction = process.env.REPLIT_DEPLOYMENT === '1' || process.env.NODE_ENV === 'production';
    const targetEnvironment = isProduction ? 'production' : 'development';

    const url = new URL(`https://${hostname}/api/v2/connection`);
    url.searchParams.set('include_secrets', 'true');
    url.searchParams.set('connector_names', connectorName);
    url.searchParams.set('environment', targetEnvironment);

    const response = await fetch(url.toString(), {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    });

    const data = await response.json();
    connectionSettings = data.items?.[0];

    if (!connectionSettings || (!connectionSettings.settings.publishable || !connectionSettings.settings.secret)) {
      throw new Error(`Stripe ${targetEnvironment} connection not found. Set STRIPE_SECRET_KEY or configure Stripe in Replit.`);
    }

    const keyType = connectionSettings.settings.secret.startsWith('sk_test_') ? 'TEST' : 'LIVE';
    log('info', `Stripe ${keyType} mode credentials loaded via Replit connector for ${targetEnvironment}`);

    credentialsCache = {
      publishableKey: connectionSettings.settings.publishable,
      secretKey: connectionSettings.settings.secret,
    };

    return credentialsCache;
  }

  throw new Error('Stripe not configured: Set STRIPE_SECRET_KEY environment variable');
}

export async function getUncachableStripeClient() {
  const { secretKey } = await getCredentials();
  return new Stripe(secretKey, {
    apiVersion: '2025-08-27.basil' as any,
  });
}

export async function getStripePublishableKey() {
  const { publishableKey } = await getCredentials();
  return publishableKey;
}

export async function getStripeSecretKey() {
  const { secretKey } = await getCredentials();
  return secretKey;
}

let stripeSync: any = null;

export async function getStripeSync() {
  if (!stripeSync) {
    const { StripeSync } = await import('stripe-replit-sync');
    const secretKey = await getStripeSecretKey();

    stripeSync = new StripeSync({
      poolConfig: {
        connectionString: process.env.DATABASE_URL!,
        max: 2,
      },
      stripeSecretKey: secretKey,
    });
  }
  return stripeSync;
}

// ============================================
// DENTALLEADGENIUS PRICING CONFIGURATION
// 4 Plans × 2 Billing Cycles = 8 Price Points
// ============================================

export interface PlanConfig {
  name: string;
  description: string;
  monthlyPrice: number;
  lifetimePrice: number;
  monthlyPriceId: string;
  lifetimePriceId: string;
  productId: string;
  features: string[];
  recommended?: boolean;
}

export const PLAN_CONFIGS: Record<string, PlanConfig> = {
  STARTER: {
    name: 'Starter Plan',
    description: 'Perfect for small dental practices just getting started with AI',
    monthlyPrice: 297,
    lifetimePrice: 997,
    monthlyPriceId: '', 
    lifetimePriceId: '',
    productId: '',
    features: [
      'AI Receptionist 24/7',
      'Up to 100 calls/month',
      'Basic appointment booking',
      'Email notifications',
      'Standard support',
    ],
  },
  PRO: {
    name: 'Pro Plan',
    description: 'For growing practices that need more power',
    monthlyPrice: 497,
    lifetimePrice: 1497,
    monthlyPriceId: '',
    lifetimePriceId: '',
    productId: '',
    features: [
      'AI Receptionist 24/7',
      'Up to 500 calls/month',
      'Advanced appointment booking',
      'SMS + Email notifications',
      'Call recordings & transcripts',
      'Priority support',
    ],
    recommended: true,
  },
  ELITE: {
    name: 'Elite Plan',
    description: 'For established practices wanting maximum growth',
    monthlyPrice: 797,
    lifetimePrice: 2497,
    monthlyPriceId: '',
    lifetimePriceId: '',
    productId: '',
    features: [
      'AI Receptionist 24/7',
      'Unlimited calls',
      'Advanced appointment booking',
      'SMS + Email notifications',
      'Patient reactivation campaigns',
      'Call recordings & transcripts',
      'Custom voice training',
      'Priority support',
    ],
  },
  ELITE_PREMIUM: {
    name: 'Elite Premium Plan',
    description: 'White-glove service for multi-location practices',
    monthlyPrice: 1497,
    lifetimePrice: 4997,
    monthlyPriceId: '',
    lifetimePriceId: '',
    productId: '',
    features: [
      'Everything in Elite',
      'Multi-location support',
      'Dedicated account manager',
      'Custom integrations',
      'Advanced analytics dashboard',
      'White-label options',
      'Quarterly strategy sessions',
      '24/7 phone support',
    ],
  },
};

export const PLANS = {
  STARTER: {
    name: 'Starter Plan',
    price: 997,
    priceId: '',
    features: PLAN_CONFIGS.STARTER.features,
  },
  ELITE: {
    name: 'Elite Plan',
    price: 2497,
    priceId: '',
    features: PLAN_CONFIGS.ELITE.features,
  },
};

// ============================================
// STRIPE PRODUCT MANAGEMENT
// ============================================

export async function initializeStripeProducts(): Promise<void> {
  try {
    const stripe = await getUncachableStripeClient();
    
    log('info', 'Checking/creating Stripe products and prices...');

    for (const [planKey, config] of Object.entries(PLAN_CONFIGS)) {
      const existingProducts = await stripe.products.search({
        query: `name:'${config.name}'`,
      });

      let product: Stripe.Product;
      
      if (existingProducts.data.length > 0) {
        product = existingProducts.data[0];
        log('info', `Product exists: ${config.name} (${product.id})`);
      } else {
        product = await stripe.products.create({
          name: config.name,
          description: config.description,
          metadata: {
            planKey,
            source: 'DentalLeadGenius',
          },
        });
        log('info', `Created product: ${config.name} (${product.id})`);
      }

      PLAN_CONFIGS[planKey].productId = product.id;

      const existingPrices = await stripe.prices.list({
        product: product.id,
        active: true,
      });

      let monthlyPrice = existingPrices.data.find(
        p => p.recurring?.interval === 'month' && p.unit_amount === config.monthlyPrice * 100
      );
      let lifetimePrice = existingPrices.data.find(
        p => !p.recurring && p.unit_amount === config.lifetimePrice * 100
      );

      if (!monthlyPrice) {
        monthlyPrice = await stripe.prices.create({
          product: product.id,
          unit_amount: config.monthlyPrice * 100,
          currency: 'usd',
          recurring: { interval: 'month' },
          metadata: {
            planKey,
            billingType: 'monthly',
          },
        });
        log('info', `Created monthly price: $${config.monthlyPrice}/mo (${monthlyPrice.id})`);
      }

      if (!lifetimePrice) {
        lifetimePrice = await stripe.prices.create({
          product: product.id,
          unit_amount: config.lifetimePrice * 100,
          currency: 'usd',
          metadata: {
            planKey,
            billingType: 'lifetime',
          },
        });
        log('info', `Created lifetime price: $${config.lifetimePrice} one-time (${lifetimePrice.id})`);
      }

      PLAN_CONFIGS[planKey].monthlyPriceId = monthlyPrice.id;
      PLAN_CONFIGS[planKey].lifetimePriceId = lifetimePrice.id;
    }

    PLANS.STARTER.priceId = PLAN_CONFIGS.STARTER.lifetimePriceId;
    PLANS.ELITE.priceId = PLAN_CONFIGS.ELITE.lifetimePriceId;

    log('info', 'All Stripe products and prices initialized successfully');
    logPricingSummary();
  } catch (error: any) {
    log('error', `Failed to initialize Stripe products: ${error.message}`);
    throw error;
  }
}

function logPricingSummary() {
  log('info', '=== PRICING SUMMARY ===');
  for (const [planKey, config] of Object.entries(PLAN_CONFIGS)) {
    log('info', `${config.name}:`);
    log('info', `  Product ID: ${config.productId}`);
    log('info', `  Monthly: $${config.monthlyPrice}/mo (${config.monthlyPriceId})`);
    log('info', `  Lifetime: $${config.lifetimePrice} (${config.lifetimePriceId})`);
  }
}

// ============================================
// PAYMENT LINK CREATION
// ============================================

export async function createPaymentLink(
  planKey: string,
  billingType: 'monthly' | 'lifetime',
  metadata?: Record<string, string>
): Promise<{ url: string; id: string }> {
  const stripe = await getUncachableStripeClient();
  const config = PLAN_CONFIGS[planKey.toUpperCase()];
  
  if (!config) {
    throw new Error(`Invalid plan: ${planKey}`);
  }

  const priceId = billingType === 'monthly' ? config.monthlyPriceId : config.lifetimePriceId;
  
  if (!priceId) {
    throw new Error(`Price not initialized for ${planKey} ${billingType}. Run initializeStripeProducts() first.`);
  }

  const paymentLink = await stripe.paymentLinks.create({
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: {
      planKey,
      billingType,
      source: 'DentalLeadGenius',
      ...metadata,
    },
    after_completion: {
      type: 'redirect',
      redirect: {
        url: `${getAppBaseUrl()}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      },
    },
  });

  log('info', `Created payment link for ${config.name} (${billingType}): ${paymentLink.id}`);

  return {
    url: paymentLink.url,
    id: paymentLink.id,
  };
}

export async function createCheckoutSession(
  planKey: string,
  billingType: 'monthly' | 'lifetime',
  customerEmail?: string,
  metadata?: Record<string, string>
): Promise<{ url: string; sessionId: string }> {
  const stripe = await getUncachableStripeClient();
  const config = PLAN_CONFIGS[planKey.toUpperCase()];
  
  if (!config) {
    throw new Error(`Invalid plan: ${planKey}`);
  }

  const priceId = billingType === 'monthly' ? config.monthlyPriceId : config.lifetimePriceId;
  
  if (!priceId) {
    throw new Error(`Price not initialized for ${planKey} ${billingType}. Run initializeStripeProducts() first.`);
  }

  const baseUrl = getAppBaseUrl();
  
  const session = await stripe.checkout.sessions.create({
    line_items: [{ price: priceId, quantity: 1 }],
    mode: billingType === 'monthly' ? 'subscription' : 'payment',
    success_url: `${baseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/payment/cancel`,
    customer_email: customerEmail,
    metadata: {
      planKey,
      billingType,
      source: 'DentalLeadGenius',
      ...metadata,
    },
  });

  log('info', `Created checkout session for ${config.name} (${billingType}): ${session.id}`);

  return {
    url: session.url!,
    sessionId: session.id,
  };
}

// ============================================
// STRIPE STATUS CHECK
// ============================================

export async function getStripeStatus(): Promise<{
  connected: boolean;
  mode: 'test' | 'live';
  productsConfigured: boolean;
  plans: Array<{
    name: string;
    productId: string;
    monthlyPriceId: string;
    lifetimePriceId: string;
    monthlyPrice: number;
    lifetimePrice: number;
  }>;
}> {
  try {
    const stripe = await getUncachableStripeClient();
    const { secretKey } = await getCredentials();
    const mode = secretKey.startsWith('sk_test_') ? 'test' : 'live';
    
    await stripe.balance.retrieve();

    const productsConfigured = Object.values(PLAN_CONFIGS).every(
      config => config.productId && config.monthlyPriceId && config.lifetimePriceId
    );

    return {
      connected: true,
      mode,
      productsConfigured,
      plans: Object.entries(PLAN_CONFIGS).map(([key, config]) => ({
        name: config.name,
        productId: config.productId,
        monthlyPriceId: config.monthlyPriceId,
        lifetimePriceId: config.lifetimePriceId,
        monthlyPrice: config.monthlyPrice,
        lifetimePrice: config.lifetimePrice,
      })),
    };
  } catch (error: any) {
    log('error', `Stripe status check failed: ${error.message}`);
    return {
      connected: false,
      mode: 'test',
      productsConfigured: false,
      plans: [],
    };
  }
}
