import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SEO } from "@/components/seo";
import { 
  Phone, 
  ArrowRight,
  Users,
  Target,
  Zap,
  Shield,
  Heart,
  Award,
  Sparkles,
  Building2,
  TrendingUp,
  CheckCircle2,
  Star
} from "lucide-react";

const stats = [
  { value: "500+", label: "Dental Practices", icon: Building2 },
  { value: "2M+", label: "Leads Processed", icon: Users },
  { value: "98%", label: "Customer Satisfaction", icon: Heart },
  { value: "$50M+", label: "Revenue Generated", icon: TrendingUp },
];

const values = [
  {
    icon: Target,
    title: "Patient-First Innovation",
    description: "Every feature we build starts with one question: how does this help dental practices serve their patients better?",
  },
  {
    icon: Shield,
    title: "Trust & Security",
    description: "We handle sensitive patient data with the highest standards of security, privacy, and HIPAA compliance.",
  },
  {
    icon: Zap,
    title: "Continuous Improvement",
    description: "We're constantly evolving our AI and features based on real feedback from dental professionals.",
  },
  {
    icon: Heart,
    title: "Partnership Mindset",
    description: "We succeed when our customers succeed. That's why we offer dedicated support and success management.",
  },
];

const team = [
  {
    name: "Dr. Sarah Chen",
    role: "CEO & Co-Founder",
    description: "Former dental practice owner who experienced firsthand the challenges of patient acquisition.",
  },
  {
    name: "Michael Rodriguez",
    role: "CTO & Co-Founder",
    description: "AI/ML expert with 15 years of experience building healthcare technology solutions.",
  },
  {
    name: "Jennifer Walsh",
    role: "VP of Customer Success",
    description: "Dedicated to ensuring every dental practice gets maximum value from our platform.",
  },
  {
    name: "David Kim",
    role: "Head of Product",
    description: "Focused on building intuitive tools that dental teams actually want to use.",
  },
];

const milestones = [
  { year: "2021", event: "Company founded with a mission to revolutionize dental practice growth" },
  { year: "2022", event: "Launched AI Receptionist, serving 50+ practices" },
  { year: "2023", event: "Expanded to 300+ practices, introduced lead enrichment pipeline" },
  { year: "2024", event: "Enterprise launch with multi-tenant architecture and advanced analytics" },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background">
      <SEO 
        title="About Us" 
        description="Learn about DentalLeadGenius - the team transforming dental practice growth with AI-powered patient acquisition. Founded by dentists, built for dentists."
      />
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60" data-testid="header-about">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link href="/">
            <div className="flex items-center gap-2 cursor-pointer">
              <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
                <Phone className="h-4 w-4 text-primary-foreground" />
              </div>
              <span className="font-bold text-xl">DentalLeadGenius</span>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-6" data-testid="nav-about">
            <Link href="/features" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-nav-features">Features</Link>
            <Link href="/pricing" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-nav-pricing">Pricing</Link>
            <Link href="/about" className="text-sm font-medium text-primary" data-testid="link-nav-about">About</Link>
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
            Our Story
          </Badge>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-6 animate-slide-up">
            Transforming How Dental
            <span className="text-primary block">Practices Grow</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto animate-slide-up" style={{ animationDelay: "0.1s" }}>
            We believe every dental practice deserves access to the same powerful growth tools 
            that large DSOs use. Our mission is to democratize patient acquisition technology.
          </p>
        </div>
      </section>

      <section className="py-16 bg-primary text-primary-foreground">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8" data-testid="section-stats">
            {stats.map((stat, index) => (
              <div key={stat.label} className="text-center" data-testid={`stat-${index}`}>
                <stat.icon className="h-8 w-8 mx-auto mb-3 opacity-80" />
                <div className="text-3xl md:text-4xl font-bold mb-1" data-testid={`stat-value-${index}`}>{stat.value}</div>
                <div className="text-sm opacity-80" data-testid={`stat-label-${index}`}>{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl md:text-4xl font-bold mb-6">Why We Built This</h2>
              <div className="space-y-4 text-muted-foreground">
                <p>
                  Our founder, Dr. Sarah Chen, spent 12 years running a successful dental practice. 
                  But she noticed a troubling pattern: while patient care kept improving, the business 
                  side of dentistry was stuck in the past.
                </p>
                <p>
                  Missed calls meant missed revenue. Manual follow-ups consumed hours. And finding 
                  qualified new patients felt like searching for a needle in a haystack.
                </p>
                <p>
                  She teamed up with AI expert Michael Rodriguez to build the solution she wished 
                  she'd had: an intelligent platform that handles patient communication 24/7, 
                  automatically discovers and qualifies leads, and provides the insights needed 
                  to grow a thriving practice.
                </p>
                <p className="font-medium text-foreground">
                  Today, DentalLeadGenius serves hundreds of practices, helping them recover 
                  thousands in missed revenue and grow their patient base consistently.
                </p>
              </div>
            </div>
            <div className="bg-muted/30 rounded-2xl p-8">
              <h3 className="font-semibold text-lg mb-4" data-testid="text-timeline-title">Our Timeline</h3>
              <div className="space-y-6" data-testid="section-timeline">
                {milestones.map((milestone, index) => (
                  <div key={milestone.year} className="flex gap-4" data-testid={`timeline-item-${index}`}>
                    <div className="flex flex-col items-center">
                      <div className="h-10 w-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold" data-testid={`timeline-year-badge-${index}`}>
                        {milestone.year.slice(2)}
                      </div>
                      {index < milestones.length - 1 && (
                        <div className="w-0.5 h-full bg-border mt-2" />
                      )}
                    </div>
                    <div className="pb-6">
                      <div className="font-semibold" data-testid={`timeline-year-${index}`}>{milestone.year}</div>
                      <div className="text-sm text-muted-foreground" data-testid={`timeline-event-${index}`}>{milestone.event}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-20 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Our Values</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              The principles that guide everything we do
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {values.map((value) => (
              <Card key={value.title} className="hover-elevate">
                <CardHeader>
                  <div className="h-12 w-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-4">
                    <value.icon className="h-6 w-6" />
                  </div>
                  <CardTitle className="text-lg">{value.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{value.description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Leadership Team</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Experienced professionals dedicated to your success
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {team.map((member) => (
              <Card key={member.name} className="hover-elevate text-center">
                <CardHeader>
                  <div className="h-20 w-20 rounded-full bg-muted mx-auto mb-4 flex items-center justify-center">
                    <Users className="h-8 w-8 text-muted-foreground" />
                  </div>
                  <CardTitle className="text-lg">{member.name}</CardTitle>
                  <CardDescription className="text-primary font-medium">{member.role}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{member.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 bg-muted/30">
        <div className="container mx-auto px-4">
          <Card className="max-w-4xl mx-auto border-primary/20 bg-primary/5">
            <CardContent className="p-8 md:p-12 text-center">
              <Award className="h-12 w-12 text-primary mx-auto mb-6" />
              <h2 className="text-2xl md:text-3xl font-bold mb-4">
                Trusted by Dental Professionals
              </h2>
              <p className="text-muted-foreground mb-8 max-w-2xl mx-auto">
                "DentalLeadGenius transformed our practice. We went from missing 30% of calls 
                to converting 90% of inquiries. The ROI was immediate and substantial."
              </p>
              <div className="flex items-center justify-center gap-1 mb-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star key={star} className="h-5 w-5 fill-primary text-primary" />
                ))}
              </div>
              <p className="font-medium">Dr. James Morrison</p>
              <p className="text-sm text-muted-foreground">Morrison Family Dentistry, TX</p>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="py-20">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-6">Join Our Growing Family</h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8">
            See how DentalLeadGenius can help your practice thrive. Schedule a personalized demo today.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/demo">
              <Button size="lg" data-testid="button-schedule-demo">
                Schedule Demo
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link href="/contact">
              <Button variant="outline" size="lg" data-testid="button-contact-us">
                Contact Us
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
