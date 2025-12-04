import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Phone, 
  Check, 
  ArrowRight,
  Star,
  Zap,
  Shield,
  Users,
  Building2,
  MessageSquare,
  Calendar,
  BarChart3,
  Headphones
} from "lucide-react";

const plans = [
  {
    name: "Starter",
    price: 297,
    description: "Perfect for solo practices getting started with AI",
    popular: false,
    features: [
      "Up to 500 calls/month",
      "AI receptionist (business hours)",
      "Basic appointment scheduling",
      "Email notifications",
      "Standard support",
      "1 phone number",
    ],
    cta: "Start Free Trial",
    ctaVariant: "outline" as const,
  },
  {
    name: "Growth",
    price: 597,
    description: "For growing practices ready to maximize patient acquisition",
    popular: true,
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
    cta: "Start Free Trial",
    ctaVariant: "default" as const,
  },
  {
    name: "Elite",
    price: 1297,
    description: "Enterprise solution for multi-location practices",
    popular: false,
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
    cta: "Contact Sales",
    ctaVariant: "outline" as const,
  },
];

const faqs = [
  {
    q: "How quickly can I get started?",
    a: "Most practices are fully operational within 24-48 hours. Our team handles the complete setup, including phone number provisioning and calendar integration.",
  },
  {
    q: "What happens if the AI can't handle a call?",
    a: "The AI seamlessly transfers complex calls to your staff. It handles 95% of routine inquiries, freeing your team for high-value interactions.",
  },
  {
    q: "Is patient data secure?",
    a: "Absolutely. We're fully HIPAA compliant with enterprise-grade encryption, regular security audits, and BAA agreements for all practices.",
  },
  {
    q: "Can I keep my existing phone number?",
    a: "Yes! We can port your existing numbers or provide new dedicated lines that forward to our AI system.",
  },
  {
    q: "What's your cancellation policy?",
    a: "Cancel anytime with no penalties. We believe in earning your business every month through results, not contracts.",
  },
];

const roiPoints = [
  {
    icon: Phone,
    title: "Recover Missed Calls",
    stat: "$5,000-$15,000",
    description: "Average monthly revenue recovered from previously missed calls",
  },
  {
    icon: Calendar,
    title: "Reduce No-Shows",
    stat: "70%",
    description: "Reduction in no-shows with automated reminders",
  },
  {
    icon: Users,
    title: "Increase Bookings",
    stat: "40%",
    description: "Average increase in new patient appointments",
  },
  {
    icon: Headphones,
    title: "Save Staff Time",
    stat: "20+ hrs/week",
    description: "Staff time saved on routine phone calls",
  },
];

export default function Pricing() {
  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Link href="/">
              <div className="flex items-center gap-2 cursor-pointer">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
                  <Phone className="w-4 h-4 text-white" />
                </div>
                <span className="font-bold text-lg">DentalLeadGenius</span>
              </div>
            </Link>
            <div className="flex items-center gap-4">
              <Link href="/app">
                <Button variant="ghost" size="sm">Lead Manager</Button>
              </Link>
              <Link href="/demo">
                <Button data-testid="nav-demo">
                  Book Demo
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </nav>

      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <Badge variant="outline" className="mb-4">Simple, Transparent Pricing</Badge>
            <h1 className="text-4xl md:text-5xl font-bold mb-4">
              Choose Your Growth Plan
            </h1>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              All plans include a 14-day free trial. No credit card required. 
              Cancel anytime.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {plans.map((plan) => (
              <Card 
                key={plan.name} 
                className={`relative hover-elevate ${plan.popular ? 'border-primary shadow-lg' : ''}`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-primary text-primary-foreground">
                      <Star className="w-3 h-3 mr-1" />
                      Most Popular
                    </Badge>
                  </div>
                )}
                <CardHeader className="text-center pb-4">
                  <CardTitle className="text-2xl">{plan.name}</CardTitle>
                  <CardDescription>{plan.description}</CardDescription>
                  <div className="pt-4">
                    <span className="text-4xl font-bold">${plan.price}</span>
                    <span className="text-muted-foreground">/month</span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  <Link href="/demo">
                    <Button 
                      className="w-full" 
                      variant={plan.ctaVariant}
                      size="lg"
                      data-testid={`cta-${plan.name.toLowerCase()}`}
                    >
                      {plan.cta}
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </Link>
                  <div className="space-y-3">
                    {plan.features.map((feature) => (
                      <div key={feature} className="flex items-start gap-3">
                        <Check className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                        <span className="text-sm">{feature}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Your ROI Potential</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Most practices see positive ROI within the first month.
            </p>
          </div>
          
          <div className="grid md:grid-cols-4 gap-6 max-w-5xl mx-auto">
            {roiPoints.map((point) => (
              <Card key={point.title} className="text-center hover-elevate">
                <CardContent className="pt-6">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                    <point.icon className="w-6 h-6 text-primary" />
                  </div>
                  <p className="text-3xl font-bold text-primary mb-2">{point.stat}</p>
                  <p className="font-medium mb-1">{point.title}</p>
                  <p className="text-sm text-muted-foreground">{point.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-3xl font-bold text-center mb-12">
              Frequently Asked Questions
            </h2>
            
            <div className="space-y-6">
              {faqs.map((faq) => (
                <Card key={faq.q} className="hover-elevate">
                  <CardContent className="pt-6">
                    <h3 className="font-semibold mb-2">{faq.q}</h3>
                    <p className="text-muted-foreground">{faq.a}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="container mx-auto px-4">
          <Card className="max-w-4xl mx-auto bg-gradient-to-br from-blue-500 to-cyan-500 text-white border-0">
            <CardContent className="py-12 px-8 text-center">
              <h2 className="text-3xl font-bold mb-4">
                Ready to Transform Your Practice?
              </h2>
              <p className="text-white/90 text-lg mb-8 max-w-2xl mx-auto">
                Start your 14-day free trial today. No credit card required. 
                Full access to all features.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link href="/demo">
                  <Button size="lg" variant="secondary" className="gap-2 px-8">
                    Start Free Trial
                    <ArrowRight className="w-5 h-5" />
                  </Button>
                </Link>
                <Button size="lg" variant="outline" className="bg-transparent border-white text-white hover:bg-white/10 gap-2 px-8">
                  <MessageSquare className="w-5 h-5" />
                  Chat with Sales
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <footer className="border-t py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p>&copy; {new Date().getFullYear()} DentalLeadGenius. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
