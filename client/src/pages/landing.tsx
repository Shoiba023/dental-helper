import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  Building2
} from "lucide-react";

const headlines = [
  {
    id: "A",
    title: "24/7 AI Receptionist",
    subtitle: "Never Miss Another Patient Call",
  },
  {
    id: "B", 
    title: "Never Miss Another Call",
    subtitle: "AI-Powered Patient Communication",
  },
];

const features = [
  {
    icon: Phone,
    title: "24/7 Call Handling",
    description: "AI answers every call instantly, day or night. No more missed appointments.",
  },
  {
    icon: Calendar,
    title: "Smart Scheduling",
    description: "Automatically books appointments directly into your calendar system.",
  },
  {
    icon: MessageSquare,
    title: "SMS & Email Follow-up",
    description: "Automated reminders reduce no-shows by up to 70%.",
  },
  {
    icon: TrendingUp,
    title: "Revenue Recovery",
    description: "Recover $5,000-$15,000/month in missed revenue from unanswered calls.",
  },
  {
    icon: Shield,
    title: "HIPAA Compliant",
    description: "Enterprise-grade security for patient data protection.",
  },
  {
    icon: BarChart3,
    title: "Analytics Dashboard",
    description: "Real-time insights into call volume, bookings, and patient satisfaction.",
  },
];

const testimonials = [
  {
    name: "Dr. Sarah Chen",
    practice: "Smile Dental Calgary",
    quote: "We recovered over $12,000 in our first month. The AI handles calls better than we could!",
    rating: 5,
  },
  {
    name: "Dr. Michael Rodriguez",
    practice: "Family Dentistry Toronto",
    quote: "Our no-show rate dropped from 18% to 5%. This system pays for itself.",
    rating: 5,
  },
  {
    name: "Dr. Emily Watson",
    practice: "Premier Dental Vancouver",
    quote: "Patients love being able to book at 2 AM. Our appointment volume is up 40%.",
    rating: 5,
  },
];

const stats = [
  { value: "1,148+", label: "Clinics Analyzed" },
  { value: "97%", label: "Call Answer Rate" },
  { value: "$10K+", label: "Avg Monthly Recovery" },
  { value: "24/7", label: "Always Available" },
];

export default function Landing() {
  const [selectedHeadline] = useState(() => 
    headlines[Math.random() > 0.5 ? 0 : 1]
  );

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
                <Phone className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-lg">DentalLeadGenius</span>
            </div>
            <div className="flex items-center gap-4">
              <Link href="/pricing">
                <Button variant="ghost" size="sm" data-testid="nav-pricing">Pricing</Button>
              </Link>
              <Link href="/app">
                <Button variant="ghost" size="sm" data-testid="nav-app">Lead Manager</Button>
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

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 via-transparent to-cyan-500/5" />
        <div className="container mx-auto px-4 py-16 md:py-24">
          <div className="max-w-4xl mx-auto text-center space-y-8">
            <Badge variant="outline" className="px-4 py-1" data-testid="badge-headline-variant">
              Variant {selectedHeadline.id} Active
            </Badge>
            
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight" data-testid="hero-headline">
              {selectedHeadline.title}
            </h1>
            
            <p className="text-xl md:text-2xl text-muted-foreground max-w-2xl mx-auto">
              {selectedHeadline.subtitle}. Stop losing patients to missed calls. 
              Our AI receptionist answers every call, books appointments, and follows up automatically.
            </p>
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/demo">
                <Button size="lg" className="gap-2 px-8" data-testid="cta-primary">
                  Start Free Trial
                  <ArrowRight className="w-5 h-5" />
                </Button>
              </Link>
              <Link href="/pricing">
                <Button size="lg" variant="outline" className="gap-2 px-8" data-testid="cta-secondary">
                  View Pricing
                </Button>
              </Link>
            </div>
            
            <p className="text-sm text-muted-foreground">
              No credit card required. Setup in 5 minutes. Cancel anytime.
            </p>
          </div>
        </div>
      </section>

      <section className="py-12 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map((stat) => (
              <div key={stat.label} className="text-center">
                <p className="text-3xl md:text-4xl font-bold text-primary">{stat.value}</p>
                <p className="text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Everything Your Practice Needs
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Complete AI-powered patient communication system designed specifically for dental practices.
            </p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature) => (
              <Card key={feature.title} className="hover-elevate">
                <CardContent className="pt-6">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                    <feature.icon className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">{feature.title}</h3>
                  <p className="text-muted-foreground">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Trusted by Dental Practices
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Join hundreds of practices that have transformed their patient communication.
            </p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-6">
            {testimonials.map((testimonial) => (
              <Card key={testimonial.name} className="hover-elevate">
                <CardContent className="pt-6">
                  <div className="flex gap-1 mb-4">
                    {[...Array(testimonial.rating)].map((_, i) => (
                      <Star key={i} className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                    ))}
                  </div>
                  <p className="text-muted-foreground mb-4">"{testimonial.quote}"</p>
                  <div>
                    <p className="font-semibold">{testimonial.name}</p>
                    <p className="text-sm text-muted-foreground">{testimonial.practice}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto">
            <Card className="bg-gradient-to-br from-blue-500 to-cyan-500 text-white border-0">
              <CardContent className="py-12 px-8 text-center">
                <h2 className="text-3xl md:text-4xl font-bold mb-4">
                  Ready to Never Miss Another Call?
                </h2>
                <p className="text-white/90 text-lg mb-8 max-w-2xl mx-auto">
                  Join 1,000+ dental practices already using AI to grow their patient base. 
                  Start your free trial today—no credit card required.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                  <Link href="/demo">
                    <Button size="lg" variant="secondary" className="gap-2 px-8" data-testid="cta-final">
                      Book Your Free Demo
                      <ArrowRight className="w-5 h-5" />
                    </Button>
                  </Link>
                  <Link href="/pricing">
                    <Button size="lg" variant="outline" className="bg-transparent border-white text-white hover:bg-white/10 gap-2 px-8">
                      See Pricing
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <footer className="border-t py-12">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-4 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
                  <Phone className="w-4 h-4 text-white" />
                </div>
                <span className="font-bold">DentalLeadGenius</span>
              </div>
              <p className="text-sm text-muted-foreground">
                AI-powered patient communication for modern dental practices.
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Product</h4>
              <div className="space-y-2 text-sm text-muted-foreground">
                <Link href="/pricing"><p className="hover:text-foreground cursor-pointer">Pricing</p></Link>
                <Link href="/demo"><p className="hover:text-foreground cursor-pointer">Book Demo</p></Link>
                <Link href="/dashboard"><p className="hover:text-foreground cursor-pointer">Dashboard</p></Link>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Resources</h4>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p className="hover:text-foreground cursor-pointer">Case Studies</p>
                <p className="hover:text-foreground cursor-pointer">ROI Calculator</p>
                <p className="hover:text-foreground cursor-pointer">Integration Guide</p>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Company</h4>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p className="hover:text-foreground cursor-pointer">About Us</p>
                <p className="hover:text-foreground cursor-pointer">Contact</p>
                <p className="hover:text-foreground cursor-pointer">Privacy Policy</p>
              </div>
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
