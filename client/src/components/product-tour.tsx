import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { X, ChevronRight, ChevronLeft, Sparkles, BarChart3, Mail, Calendar, CreditCard, Bot } from "lucide-react";

interface TourStep {
  id: string;
  title: string;
  description: string;
  icon: typeof Sparkles;
  highlight?: string;
}

const tourSteps: TourStep[] = [
  {
    id: "welcome",
    title: "Welcome to DentalLeadGenius",
    description: "Your AI-powered platform for dental practice growth. Let's take a quick tour of the key features.",
    icon: Sparkles,
  },
  {
    id: "leads",
    title: "Lead Discovery",
    description: "Automatically discover and collect dental clinic leads from Google Maps. Our AI enriches each lead with verified contact information.",
    icon: BarChart3,
  },
  {
    id: "enrichment",
    title: "AI Enrichment Pipeline",
    description: "Our 6-phase AI pipeline scores, validates, and enriches every lead. Get email verification, fraud detection, and quality scoring automatically.",
    icon: Mail,
  },
  {
    id: "campaigns",
    title: "Nurture Campaigns",
    description: "Automated 5-day email sequences to convert leads into customers. Smart follow-ups and reactivation campaigns included.",
    icon: Calendar,
  },
  {
    id: "receptionist",
    title: "24/7 AI Receptionist",
    description: "Never miss another call. Our AI handles appointments, answers questions, and captures leads around the clock.",
    icon: Bot,
  },
  {
    id: "billing",
    title: "Flexible Plans",
    description: "Choose from Starter ($297/mo), Growth ($597/mo), or Elite ($1,297/mo) plans. Start with a 14-day free trial.",
    icon: CreditCard,
  },
];

interface ProductTourProps {
  onComplete?: () => void;
  forceShow?: boolean;
}

export function ProductTour({ onComplete, forceShow = false }: ProductTourProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    const hasSeenTour = localStorage.getItem("dlg_tour_completed");
    if (!hasSeenTour || forceShow) {
      const timer = setTimeout(() => setIsVisible(true), 1000);
      return () => clearTimeout(timer);
    }
  }, [forceShow]);

  const handleNext = () => {
    if (currentStep < tourSteps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleComplete();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleComplete = () => {
    localStorage.setItem("dlg_tour_completed", "true");
    setIsVisible(false);
    onComplete?.();
  };

  const handleSkip = () => {
    localStorage.setItem("dlg_tour_completed", "true");
    setIsVisible(false);
    onComplete?.();
  };

  if (!isVisible) return null;

  const step = tourSteps[currentStep];
  const Icon = step.icon;
  const isLastStep = currentStep === tourSteps.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
      <Card className="w-full max-w-lg animate-scale-in shadow-2xl">
        <CardHeader className="relative pb-2">
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-4 top-4"
            onClick={handleSkip}
            data-testid="button-tour-skip"
          >
            <X className="w-4 h-4" />
          </Button>
          
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-xl bg-gradient-primary flex items-center justify-center">
              <Icon className="w-6 h-6 text-primary-foreground" />
            </div>
            <Badge variant="secondary" className="text-xs">
              Step {currentStep + 1} of {tourSteps.length}
            </Badge>
          </div>
          
          <CardTitle className="text-xl">{step.title}</CardTitle>
          <CardDescription className="text-base">{step.description}</CardDescription>
        </CardHeader>
        
        <CardContent>
          <div className="flex justify-center gap-1.5 py-4">
            {tourSteps.map((_, index) => (
              <button
                key={index}
                onClick={() => setCurrentStep(index)}
                className={`w-2 h-2 rounded-full transition-all ${
                  index === currentStep 
                    ? "bg-primary w-6" 
                    : "bg-muted hover:bg-muted-foreground/30"
                }`}
                data-testid={`button-tour-step-${index}`}
              />
            ))}
          </div>
        </CardContent>
        
        <CardFooter className="flex justify-between gap-2">
          <Button
            variant="ghost"
            onClick={handlePrev}
            disabled={currentStep === 0}
            data-testid="button-tour-prev"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Back
          </Button>
          
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleSkip}
              data-testid="button-tour-skip-footer"
            >
              Skip Tour
            </Button>
            <Button
              onClick={handleNext}
              data-testid="button-tour-next"
            >
              {isLastStep ? "Get Started" : "Next"}
              {!isLastStep && <ChevronRight className="w-4 h-4 ml-1" />}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}

export function TourTrigger() {
  const [showTour, setShowTour] = useState(false);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setShowTour(true)}
        className="gap-2"
        data-testid="button-start-tour"
      >
        <Sparkles className="w-4 h-4" />
        Product Tour
      </Button>
      {showTour && (
        <ProductTour 
          forceShow={true} 
          onComplete={() => setShowTour(false)} 
        />
      )}
    </>
  );
}

export default ProductTour;
