# Billing Architecture Documentation

## Overview

DentalLeadGenius uses Stripe for subscription billing, featuring tiered pricing, free trials, and automated invoice management.

## Pricing Plans

### Starter - $297/month
- Up to 500 calls/month
- AI receptionist (business hours)
- Basic appointment scheduling
- Email notifications
- Standard support
- 1 phone number

### Growth - $597/month (Most Popular)
- Up to 2,000 calls/month
- 24/7 AI receptionist
- Smart scheduling with calendar sync
- SMS & email follow-ups
- Priority support
- 3 phone numbers
- Patient reactivation campaigns
- Analytics dashboard
- HIPAA compliance audit

### Elite - $1,297/month
- Unlimited calls
- 24/7 AI receptionist
- Advanced scheduling & routing
- Full automation suite
- Dedicated account manager
- Unlimited phone numbers
- Multi-location support
- Custom integrations
- White-label options
- SLA guarantee
- On-site training

## Stripe Integration

### Configuration
```typescript
// Environment variables
STRIPE_SECRET_KEY=sk_live_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
STRIPE_PRICE_STARTER=price_xxx
STRIPE_PRICE_GROWTH=price_xxx
STRIPE_PRICE_ELITE=price_xxx
```

### Product Setup
```typescript
// Stripe product configuration
const products = {
  starter: {
    name: 'DentalLeadGenius Starter',
    priceId: 'price_starter',
    amount: 29700, // cents
    interval: 'month',
    metadata: {
      calls_limit: '500',
      phone_numbers: '1',
      ai_hours: 'business'
    }
  },
  // ... other plans
};
```

## Subscription Lifecycle

### Creation Flow
1. User selects plan
2. Checkout session created
3. User completes Stripe Checkout
4. Webhook receives `checkout.session.completed`
5. Subscription created in database
6. Tenant upgraded to paid status

### Trial Flow
1. 14-day free trial starts
2. Full feature access
3. Day 10: Trial ending reminder
4. Day 13: Final reminder
5. Day 14: Trial ends
6. Auto-convert if payment method on file

### Cancellation Flow
1. User initiates cancellation
2. `cancel_at_period_end` set to true
3. Access continues until period end
4. Subscription ends
5. Account moves to free tier or suspended

## API Endpoints

### GET /api/billing/plans
Returns all available plans.

### POST /api/billing/checkout
Creates Stripe Checkout session.
```typescript
interface CheckoutRequest {
  planId: string;
  tenantId: string;
}

interface CheckoutResponse {
  checkoutUrl: string;
  sessionId: string;
}
```

### GET /api/billing/subscription/:tenantId
Returns current subscription status.

### POST /api/billing/subscription/create
Creates subscription (for trials).
```typescript
interface CreateSubscriptionRequest {
  tenantId: string;
  planId: string;
  trialDays?: number;
}
```

### POST /api/billing/subscription/cancel
Cancels subscription.
```typescript
interface CancelRequest {
  tenantId: string;
  atPeriodEnd: boolean; // true = cancel at end of billing period
}
```

### POST /api/billing/portal
Creates Stripe Customer Portal session for self-service billing management.

### POST /api/billing/webhook
Handles Stripe webhook events.

## Webhook Events

### Handled Events
| Event | Action |
|-------|--------|
| checkout.session.completed | Create subscription |
| customer.subscription.created | Activate subscription |
| customer.subscription.updated | Update subscription |
| customer.subscription.deleted | Cancel subscription |
| invoice.paid | Record payment |
| invoice.payment_failed | Notify, retry |

### Webhook Handler
```typescript
app.post('/api/billing/webhook', async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const event = stripe.webhooks.constructEvent(
    req.body,
    sig,
    process.env.STRIPE_WEBHOOK_SECRET
  );
  
  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutComplete(event.data.object);
      break;
    case 'invoice.payment_failed':
      await handlePaymentFailed(event.data.object);
      break;
    // ... other events
  }
  
  res.json({ received: true });
});
```

## Invoice Management

### Invoice States
- **Draft**: Being prepared
- **Open**: Awaiting payment
- **Paid**: Payment successful
- **Void**: Canceled
- **Uncollectible**: Payment failed permanently

### Invoice Items
- Subscription fee
- Overage charges (calls over limit)
- Add-on services
- Pro-rated adjustments

## Payment Methods

### Supported
- Credit/Debit Cards (Visa, Mastercard, Amex)
- ACH Bank Transfer (US only)
- Wire Transfer (Elite plan only)

### Card Storage
- PCI-compliant via Stripe
- No card data stored locally
- Customer can update via portal

## Proration

### Upgrades
- Immediate access to new features
- Pro-rated charge for remaining period
- Next invoice reflects new price

### Downgrades
- Takes effect at period end
- No refunds for current period
- Features retained until downgrade effective

## Dunning Management

### Failed Payment Flow
1. Payment fails
2. Email notification sent
3. Retry after 3 days
4. Second failure: Email + SMS
5. Retry after 5 days
6. Third failure: Account suspended
7. Final notice: 7 days to resolve
8. Account canceled

### Grace Period
- 7 days for payment resolution
- Limited feature access during grace period
- Full access restored on successful payment

## Reporting

### Revenue Metrics
- Monthly Recurring Revenue (MRR)
- Annual Recurring Revenue (ARR)
- Average Revenue Per User (ARPU)
- Lifetime Value (LTV)
- Churn Rate

### Dashboard Metrics
```typescript
interface BillingMetrics {
  mrr: number;
  arr: number;
  activeSubscriptions: number;
  trialConversions: number;
  churnRate: number;
  avgRevenuePerUser: number;
}
```

## Testing

### Test Cards
```
Success: 4242 4242 4242 4242
Decline: 4000 0000 0000 0002
3D Secure: 4000 0027 6000 3184
```

### Test Webhooks
```bash
stripe listen --forward-to localhost:5000/api/billing/webhook
```

## Security

### Best Practices
- Never log full card numbers
- Use Stripe.js for frontend
- Validate webhook signatures
- Use idempotency keys
- Implement rate limiting

### PCI Compliance
- SAQ A eligible (card data never touches servers)
- Stripe handles all PCI requirements
- Annual compliance review
