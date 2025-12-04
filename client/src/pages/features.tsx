import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SEO } from "@/components/seo";
import { 
  Phone, 
  Mail, 
  Calendar, 
  CheckCircle2, 
  ArrowRight,
  Star,
  Users,
  TrendingUp,
  Zap,
  Shield,
  Clock,
  MessageSquare,
  BarChart3,
  Building2,
  Bot,
  Target,
  Bell,
  FileText,
  Globe,
  Lock,
  Headphones,
  PieChart,
  Settings,
  Sparkles
} from "lucide-react";

const featureCategories = [
  {
    title: "AI-Powered Communication",
    description: "Never miss a patient call again with intelligent automation",
    features: [
      {
        icon: Phone,
        title: "24/7 AI Receptionist",
        description: "Intelligent call handling that answers every patient inquiry instantly, day or night. Natural conversation flow with appointment booking.",
        highlight: true,
      },
      {
        icon: MessageSquare,
        title: "SMS & Email Automation",
        description: "Automated follow-ups, appointment reminders, and reactivation campaigns that reduce no-shows by up to 70%.",
      },
      {
        icon: Bot,
        title: "Smart Lead Qualification",
        description: "AI automatically scores and prioritizes leads based on intent, engagement, and conversion likelihood.",
      },
      {
        icon: Bell,
        title: "Real-Time Notifications",
        description: "Instant alerts for high-priority leads, missed calls, and important patient interactions.",
      },
    ],
  },
  {
    title: "Lead Management & Enrichment",
    description: "Discover, qualify, and convert more patients with intelligent data",
    features: [
      {
        icon: Target,
        title: "Automated Lead Discovery",
        description: "Find new dental practices and potential patients automatically from Google Maps and business directories.",
        highlight: true,
      },
      {
        icon: Sparkles,
        title: "6-Phase AI Enrichment",
        description: "Automatically enrich leads with website discovery, email extraction, verification, fraud detection, and quality scoring.",
      },
      {
        icon: Shield,
        title: "Fraud Detection",
        description: "Advanced algorithms identify suspicious patterns, fake emails, and low-quality leads before they waste your time.",
      },
      {
        icon: Star,
        title: "Lead Scoring & Tiers",
        description: "A/B/C tier classification with 0-100 scoring based on contact quality, engagement signals, and conversion potential.",
      },
    ],
  },
  {
    title: "Analytics & Insights",
    description: "Make data-driven decisions with comprehensive reporting",
    features: [
      {
        icon: BarChart3,
        title: "Real-Time Dashboard",
        description: "Live metrics on lead collection, conversion rates, campaign performance, and revenue impact.",
        highlight: true,
      },
      {
        icon: PieChart,
        title: "Quality Distribution",
        description: "Visual breakdown of lead quality tiers, geographic distribution, and enrichment pipeline status.",
      },
      {
        icon: TrendingUp,
        title: "Conversion Funnel",
        description: "Track leads from discovery through qualification to conversion with detailed stage analytics.",
      },
      {
        icon: FileText,
        title: "Custom Reports",
        description: "Export data in CSV format, generate PDF reports, and integrate with your existing systems.",
      },
    ],
  },
  {
    title: "Enterprise & Multi-Tenant",
    description: "Scale across multiple locations with enterprise-grade features",
    features: [
      {
        icon: Building2,
        title: "Multi-Location Support",
        description: "Manage multiple practices from a single dashboard with location-specific settings and reporting.",
        highlight: true,
      },
      {
        icon: Users,
        title: "Role-Based Access",
        description: "Owner, Admin, Staff, and Readonly roles with granular permissions for team collaboration.",
      },
      {
        icon: Settings,
        title: "Custom Rules Engine",
        description: "Create automated workflows with configurable conditions and actions for lead processing.",
      },
      {
        icon: Lock,
        title: "Enterprise Security",
        description: "Rate limiting, input validation, brute-force protection, and HIPAA-compliant data handling.",
      },
    ],
  },
];

const integrations = [
  { name: "Google Calendar", icon: Calendar },
  { name: "Stripe Billing", icon: Zap },
  { name: "Google Maps", icon: Globe },
  { name: "Email (SMTP)", icon: Mail },
  { name: "SMS Gateway", icon: MessageSquare },
  { name: "24/7 Support", icon: Headphones },
];

export default function FeaturesPage() {
  return (
    <div className="min-h-screen bg-background">
      <SEO 
        title="Features" 
        description="Discover DentalLeadGenius features: 24/7 AI Receptionist, automated lead discovery, 6-phase AI enrichment, smart scheduling, and enterprise-grade security for dental practices."
      />
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60" data-testid="header-features">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link href="/">
            <div className="flex items-center gap-2 cursor-pointer">
              <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
                <Phone className="h-4 w-4 text-primary-foreground" />
              </div>
              <span className="font-bold text-xl">DentalLeadGenius</span>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-6" data-testid="nav-features">
            <Link href="/features" className="text-sm font-medium text-primary" data-testid="link-nav-features">Features</Link>
            <Link href="/pricing" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-nav-pricing">Pricing</Link>
            <Link href="/about" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-nav-about">About</Link>
            <Link href="/contact" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-nav-contact">Contact</Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/app">
              <Button variant="ghost" size="sm" data-testid="button-login">Log In</Button>
            </Link>
            <Link href="/demo">
              <Button size="sm" data-testid="button-get-demo">Get Demo</Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="py-20 md:py-28">
        <div className="container mx-auto px-4 text-center">
          <Badge variant="secondary" className="mb-4 animate-fade-in">
            <Sparkles className="h-3 w-3 mr-1" />
            Complete Feature Set
          </Badge>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-6 animate-slide-up">
            Everything You Need to
            <span className="text-primary block">Grow Your Practice</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto mb-8 animate-slide-up" style={{ animationDelay: "0.1s" }}>
            From AI-powered call handling to intelligent lead scoring, DentalLeadGenius provides 
            the complete toolkit for modern dental practice growth.
          </p>
          <div className="flex flex-wrap justify-center gap-4 animate-slide-up" style={{ animationDelay: "0.2s" }}>
            <Link href="/demo">
              <Button size="lg" data-testid="button-schedule-demo">
                Schedule Demo
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link href="/pricing">
              <Button variant="outline" size="lg" data-testid="button-view-pricing">
                View Pricing
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {featureCategories.map((category, categoryIndex) => (
        <section 
          key={category.title} 
          className={`py-20 ${categoryIndex % 2 === 1 ? "bg-muted/30" : ""}`}
        >
          <div className="container mx-auto px-4">
            <div className="text-center mb-12">
              <h2 className="text-3xl md:text-4xl font-bold mb-4">{category.title}</h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                {category.description}
              </p>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              {category.features.map((feature) => (
                <Card 
                  key={feature.title} 
                  className={`hover-elevate transition-all duration-300 ${feature.highlight ? "border-primary/50 bg-primary/5" : ""}`}
                >
                  <CardHeader>
                    <div className={`h-12 w-12 rounded-lg flex items-center justify-center mb-4 ${feature.highlight ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                      <feature.icon className="h-6 w-6" />
                    </div>
                    <CardTitle className="text-lg">{feature.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-sm leading-relaxed">
                      {feature.description}
                    </CardDescription>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      ))}

      <section className="py-20 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Seamless Integrations</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Works with the tools you already use
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-6">
            {integrations.map((integration) => (
              <Card key={integration.name} className="px-6 py-4 hover-elevate">
                <div className="flex items-center gap-3">
                  <integration.icon className="h-5 w-5 text-primary" />
                  <span className="font-medium">{integration.name}</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-6">Ready to Transform Your Practice?</h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8">
            Join hundreds of dental practices already using DentalLeadGenius to grow their patient base.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/demo">
              <Button size="lg" data-testid="button-start-trial">
                Start 14-Day Free Trial
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link href="/contact">
              <Button variant="outline" size="lg" data-testid="button-contact-sales">
                Contact Sales
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t py-12 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-4 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
                  <Phone className="h-4 w-4 text-primary-foreground" />
                </div>
                <span className="font-bold">DentalLeadGenius</span>
              </div>
              <p className="text-sm text-muted-foreground">
                AI-powered patient acquisition for modern dental practices.
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Product</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><Link href="/features" className="hover:text-foreground transition-colors">Features</Link></li>
                <li><Link href="/pricing" className="hover:text-foreground transition-colors">Pricing</Link></li>
                <li><Link href="/demo" className="hover:text-foreground transition-colors">Book Demo</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Company</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><Link href="/about" className="hover:text-foreground transition-colors">About</Link></li>
                <li><Link href="/contact" className="hover:text-foreground transition-colors">Contact</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Legal</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><span className="hover:text-foreground transition-colors cursor-pointer">Privacy Policy</span></li>
                <li><span className="hover:text-foreground transition-colors cursor-pointer">Terms of Service</span></li>
                <li><span className="hover:text-foreground transition-colors cursor-pointer">HIPAA Compliance</span></li>
              </ul>
            </div>
          </div>
          <div className="border-t mt-8 pt-8 text-center text-sm text-muted-foreground">
            <p>&copy; {new Date().getFullYear()} DentalLeadGenius. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
