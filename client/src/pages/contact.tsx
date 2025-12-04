import { useState } from "react";
import { Link } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SEO } from "@/components/seo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { 
  Phone, 
  Mail, 
  MapPin,
  ArrowRight,
  CheckCircle2,
  Clock,
  MessageSquare,
  Headphones,
  Calendar,
  Sparkles,
  Send
} from "lucide-react";

const contactMethods = [
  {
    icon: Phone,
    title: "Phone",
    value: "(888) 555-DENT",
    description: "Mon-Fri 8am-6pm EST",
  },
  {
    icon: Mail,
    title: "Email",
    value: "hello@dentalleadgenius.com",
    description: "We respond within 24 hours",
  },
  {
    icon: MapPin,
    title: "Office",
    value: "Austin, TX",
    description: "By appointment only",
  },
];

const reasons = [
  "General Inquiry",
  "Sales Question",
  "Technical Support",
  "Partnership Opportunity",
  "Press/Media",
  "Other",
];

const faqs = [
  {
    question: "How quickly can I get started?",
    answer: "Most practices are up and running within 24-48 hours. Our onboarding team handles the technical setup.",
  },
  {
    question: "Is there a free trial?",
    answer: "Yes! All plans include a 14-day free trial with full access to features. No credit card required.",
  },
  {
    question: "Do you integrate with my practice management software?",
    answer: "We integrate with most major dental practice management systems. Contact us to confirm compatibility.",
  },
  {
    question: "Is my patient data secure?",
    answer: "Absolutely. We're HIPAA compliant with enterprise-grade security, encryption, and regular audits.",
  },
];

export default function ContactPage() {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    company: "",
    reason: "",
    message: "",
  });

  const submitMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      await new Promise(resolve => setTimeout(resolve, 1000));
      console.log("Contact form submitted:", data);
      return { success: true };
    },
    onSuccess: () => {
      toast({
        title: "Message Sent!",
        description: "We'll get back to you within 24 hours.",
      });
      setFormData({
        name: "",
        email: "",
        phone: "",
        company: "",
        reason: "",
        message: "",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to send message. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.message) {
      toast({
        title: "Missing Information",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }
    submitMutation.mutate(formData);
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO 
        title="Contact Us" 
        description="Get in touch with DentalLeadGenius. Schedule a demo, ask questions, or learn how we can help your dental practice grow with AI-powered patient acquisition."
      />
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60" data-testid="header-contact">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link href="/">
            <div className="flex items-center gap-2 cursor-pointer">
              <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
                <Phone className="h-4 w-4 text-primary-foreground" />
              </div>
              <span className="font-bold text-xl">DentalLeadGenius</span>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-6" data-testid="nav-contact">
            <Link href="/features" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-nav-features">Features</Link>
            <Link href="/pricing" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-nav-pricing">Pricing</Link>
            <Link href="/about" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-nav-about">About</Link>
            <Link href="/contact" className="text-sm font-medium text-primary" data-testid="link-nav-contact">Contact</Link>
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
            Get in Touch
          </Badge>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-6 animate-slide-up">
            We're Here to
            <span className="text-primary block">Help You Grow</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto animate-slide-up" style={{ animationDelay: "0.1s" }}>
            Have questions about DentalLeadGenius? Our team is ready to help you find the 
            right solution for your practice.
          </p>
        </div>
      </section>

      <section className="py-16 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-3 gap-6" data-testid="section-contact-methods">
            {contactMethods.map((method, index) => (
              <Card key={method.title} className="text-center hover-elevate" data-testid={`card-contact-method-${index}`}>
                <CardContent className="pt-8 pb-6">
                  <div className="h-14 w-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
                    <method.icon className="h-6 w-6" />
                  </div>
                  <h3 className="font-semibold text-lg mb-1" data-testid={`contact-method-title-${index}`}>{method.title}</h3>
                  <p className="text-primary font-medium mb-1" data-testid={`contact-method-value-${index}`}>{method.value}</p>
                  <p className="text-sm text-muted-foreground" data-testid={`contact-method-desc-${index}`}>{method.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="grid lg:grid-cols-2 gap-12">
            <div>
              <h2 className="text-3xl font-bold mb-6">Send Us a Message</h2>
              <p className="text-muted-foreground mb-8">
                Fill out the form below and we'll get back to you within 24 hours.
              </p>
              
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Name *</Label>
                    <Input
                      id="name"
                      placeholder="Your name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      data-testid="input-name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email *</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@example.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      data-testid="input-email"
                    />
                  </div>
                </div>
                
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone</Label>
                    <Input
                      id="phone"
                      placeholder="(555) 555-5555"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      data-testid="input-phone"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="company">Practice Name</Label>
                    <Input
                      id="company"
                      placeholder="Your dental practice"
                      value={formData.company}
                      onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                      data-testid="input-company"
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="reason">Reason for Contact</Label>
                  <Select
                    value={formData.reason}
                    onValueChange={(value) => setFormData({ ...formData, reason: value })}
                  >
                    <SelectTrigger data-testid="select-reason">
                      <SelectValue placeholder="Select a reason" />
                    </SelectTrigger>
                    <SelectContent>
                      {reasons.map((reason) => (
                        <SelectItem key={reason} value={reason}>{reason}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="message">Message *</Label>
                  <Textarea
                    id="message"
                    placeholder="Tell us how we can help..."
                    rows={5}
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    data-testid="input-message"
                  />
                </div>
                
                <Button 
                  type="submit" 
                  size="lg" 
                  className="w-full sm:w-auto"
                  disabled={submitMutation.isPending}
                  data-testid="button-submit"
                >
                  {submitMutation.isPending ? (
                    "Sending..."
                  ) : (
                    <>
                      Send Message
                      <Send className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </div>
            
            <div>
              <h2 className="text-3xl font-bold mb-6">Frequently Asked Questions</h2>
              <div className="space-y-4">
                {faqs.map((faq) => (
                  <Card key={faq.question} className="hover-elevate">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{faq.question}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <CardDescription>{faq.answer}</CardDescription>
                    </CardContent>
                  </Card>
                ))}
              </div>
              
              <Card className="mt-8 border-primary/20 bg-primary/5">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4">
                    <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                      <Calendar className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold mb-1">Prefer a Live Demo?</h3>
                      <p className="text-sm text-muted-foreground mb-4">
                        Schedule a personalized walkthrough with our team and see 
                        DentalLeadGenius in action.
                      </p>
                      <Link href="/demo">
                        <Button size="sm" data-testid="button-book-demo">
                          Book Demo
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 bg-primary text-primary-foreground">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-3 gap-8 text-center">
            <div>
              <Clock className="h-8 w-8 mx-auto mb-3 opacity-80" />
              <div className="text-2xl font-bold mb-1">24 Hours</div>
              <div className="text-sm opacity-80">Average response time</div>
            </div>
            <div>
              <Headphones className="h-8 w-8 mx-auto mb-3 opacity-80" />
              <div className="text-2xl font-bold mb-1">Dedicated Support</div>
              <div className="text-sm opacity-80">Success manager for every account</div>
            </div>
            <div>
              <MessageSquare className="h-8 w-8 mx-auto mb-3 opacity-80" />
              <div className="text-2xl font-bold mb-1">Live Chat</div>
              <div className="text-sm opacity-80">Available Mon-Fri 8am-6pm EST</div>
            </div>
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
