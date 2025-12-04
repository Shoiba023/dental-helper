import { useState } from "react";
import { Link } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { 
  Phone, 
  ArrowRight,
  CheckCircle2,
  Calendar,
  Clock,
  Users,
  Sparkles,
  Building2,
  Mail
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

const timeSlots = [
  "9:00 AM",
  "10:00 AM", 
  "11:00 AM",
  "1:00 PM",
  "2:00 PM",
  "3:00 PM",
  "4:00 PM",
];

const practiceTypes = [
  "Solo Practice",
  "Group Practice (2-5 dentists)",
  "Multi-Location Practice",
  "DSO/Corporate",
];

const demoAgenda = [
  {
    icon: Sparkles,
    title: "AI Receptionist Demo",
    description: "See the AI handle a live call in real-time",
  },
  {
    icon: Calendar,
    title: "Scheduling Integration",
    description: "Learn how we integrate with your existing systems",
  },
  {
    icon: Users,
    title: "Patient Journey",
    description: "Walk through the complete patient experience",
  },
  {
    icon: Building2,
    title: "Custom Setup",
    description: "Discuss your specific practice needs",
  },
];

export default function Demo() {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    practiceName: "",
    contactName: "",
    email: "",
    phone: "",
    practiceType: "",
    preferredDate: "",
    preferredTime: "",
    notes: "",
  });
  const [submitted, setSubmitted] = useState(false);

  const bookDemoMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const res = await apiRequest("POST", "/api/demo/book", data);
      return res.json();
    },
    onSuccess: () => {
      setSubmitted(true);
      toast({
        title: "Demo Booked!",
        description: "We'll send you a confirmation email shortly.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Booking Failed",
        description: error.message || "Please try again or contact us directly.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    bookDemoMutation.mutate(formData);
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const getNextDays = () => {
    const days = [];
    const today = new Date();
    for (let i = 1; i <= 14; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      if (date.getDay() !== 0 && date.getDay() !== 6) {
        days.push(date.toISOString().split('T')[0]);
      }
    }
    return days;
  };

  if (submitted) {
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
            </div>
          </div>
        </nav>

        <div className="container mx-auto px-4 py-16 md:py-24">
          <div className="max-w-2xl mx-auto text-center">
            <div className="w-20 h-20 rounded-full bg-green-500/10 flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="w-10 h-10 text-green-500" />
            </div>
            <h1 className="text-3xl md:text-4xl font-bold mb-4">
              Demo Booked Successfully!
            </h1>
            <p className="text-muted-foreground text-lg mb-8">
              Thank you, {formData.contactName}! We've received your demo request for{' '}
              <strong>{formData.practiceName}</strong>.
            </p>
            <Card className="text-left mb-8">
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-primary" />
                  <span>
                    <strong>Date:</strong> {new Date(formData.preferredDate).toLocaleDateString('en-US', { 
                      weekday: 'long', 
                      year: 'numeric', 
                      month: 'long', 
                      day: 'numeric' 
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-primary" />
                  <span><strong>Time:</strong> {formData.preferredTime} (Your Local Time)</span>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="w-5 h-5 text-primary" />
                  <span><strong>Confirmation sent to:</strong> {formData.email}</span>
                </div>
              </CardContent>
            </Card>
            <p className="text-sm text-muted-foreground mb-6">
              Check your email for calendar invite and Zoom link.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/">
                <Button variant="outline">
                  Back to Home
                </Button>
              </Link>
              <Link href="/pricing">
                <Button>
                  View Pricing
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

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
            <Link href="/pricing">
              <Button variant="ghost" size="sm">View Pricing</Button>
            </Link>
          </div>
        </div>
      </nav>

      <div className="container mx-auto px-4 py-12 md:py-16">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-3xl md:text-4xl font-bold mb-4">
              Book Your Free Demo
            </h1>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              See how AI can transform your practice in a personalized 30-minute session.
              No pressure, no obligation.
            </p>
          </div>

          <div className="grid md:grid-cols-5 gap-8">
            <div className="md:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>What to Expect</CardTitle>
                  <CardDescription>Your personalized demo includes:</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {demoAgenda.map((item) => (
                    <div key={item.title} className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <item.icon className="w-5 h-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">{item.title}</p>
                        <p className="text-sm text-muted-foreground">{item.description}</p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="bg-muted/50">
                <CardContent className="pt-6">
                  <div className="flex items-center gap-3 mb-3">
                    <Clock className="w-5 h-5 text-primary" />
                    <span className="font-medium">30 Minutes</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Quick, focused session tailored to your practice needs. 
                    We respect your time.
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card className="md:col-span-3">
              <CardHeader>
                <CardTitle>Schedule Your Demo</CardTitle>
                <CardDescription>Fill out the form and we'll confirm within 2 hours</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="practiceName">Practice Name *</Label>
                      <Input
                        id="practiceName"
                        placeholder="Smile Dental Clinic"
                        value={formData.practiceName}
                        onChange={(e) => handleChange("practiceName", e.target.value)}
                        required
                        data-testid="input-practice-name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="contactName">Your Name *</Label>
                      <Input
                        id="contactName"
                        placeholder="Dr. Sarah Chen"
                        value={formData.contactName}
                        onChange={(e) => handleChange("contactName", e.target.value)}
                        required
                        data-testid="input-contact-name"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="email">Email *</Label>
                      <Input
                        id="email"
                        type="email"
                        placeholder="sarah@smiledental.com"
                        value={formData.email}
                        onChange={(e) => handleChange("email", e.target.value)}
                        required
                        data-testid="input-email"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone</Label>
                      <Input
                        id="phone"
                        type="tel"
                        placeholder="(555) 123-4567"
                        value={formData.phone}
                        onChange={(e) => handleChange("phone", e.target.value)}
                        data-testid="input-phone"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="practiceType">Practice Type *</Label>
                    <Select 
                      value={formData.practiceType}
                      onValueChange={(value) => handleChange("practiceType", value)}
                    >
                      <SelectTrigger data-testid="select-practice-type">
                        <SelectValue placeholder="Select practice type" />
                      </SelectTrigger>
                      <SelectContent>
                        {practiceTypes.map((type) => (
                          <SelectItem key={type} value={type}>{type}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="preferredDate">Preferred Date *</Label>
                      <Select 
                        value={formData.preferredDate}
                        onValueChange={(value) => handleChange("preferredDate", value)}
                      >
                        <SelectTrigger data-testid="select-date">
                          <SelectValue placeholder="Select date" />
                        </SelectTrigger>
                        <SelectContent>
                          {getNextDays().map((date) => (
                            <SelectItem key={date} value={date}>
                              {new Date(date).toLocaleDateString('en-US', { 
                                weekday: 'short', 
                                month: 'short', 
                                day: 'numeric' 
                              })}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="preferredTime">Preferred Time *</Label>
                      <Select 
                        value={formData.preferredTime}
                        onValueChange={(value) => handleChange("preferredTime", value)}
                      >
                        <SelectTrigger data-testid="select-time">
                          <SelectValue placeholder="Select time" />
                        </SelectTrigger>
                        <SelectContent>
                          {timeSlots.map((time) => (
                            <SelectItem key={time} value={time}>{time}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="notes">Anything specific you'd like to discuss?</Label>
                    <Textarea
                      id="notes"
                      placeholder="Tell us about your current challenges or specific features you're interested in..."
                      value={formData.notes}
                      onChange={(e) => handleChange("notes", e.target.value)}
                      rows={3}
                      data-testid="input-notes"
                    />
                  </div>

                  <Button 
                    type="submit" 
                    className="w-full" 
                    size="lg"
                    disabled={bookDemoMutation.isPending}
                    data-testid="button-submit"
                  >
                    {bookDemoMutation.isPending ? "Booking..." : "Book My Free Demo"}
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>

                  <p className="text-xs text-center text-muted-foreground">
                    By booking, you agree to receive emails about your demo. 
                    We'll never spam you.
                  </p>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <footer className="border-t py-8 mt-12">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p>&copy; {new Date().getFullYear()} DentalLeadGenius. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
