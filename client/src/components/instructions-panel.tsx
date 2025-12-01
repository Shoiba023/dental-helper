import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";
import { Copy, ExternalLink, MapPin, ClipboardList, MousePointerClick, Link2, CloudUpload } from "lucide-react";

interface InstructionsPanelProps {
  currentCity: string;
  onCityChange: (city: string) => void;
}

export function InstructionsPanel({ currentCity, onCityChange }: InstructionsPanelProps) {
  const { toast } = useToast();
  const { data: config } = useQuery<{ hasGoogleApiKey: boolean; syncConfigured: boolean }>({
    queryKey: ["/api/config"],
  });

  const generateSearchUrl = () => {
    if (!currentCity.trim()) return "";
    const encodedCity = encodeURIComponent(`dentist in ${currentCity.trim()}`);
    return `https://www.google.com/maps/search/${encodedCity}`;
  };

  const handleCopySearchUrl = () => {
    const url = generateSearchUrl();
    if (!url) {
      toast({
        title: "Enter a city first",
        description: "Please enter a city or region to generate the search URL.",
        variant: "destructive",
      });
      return;
    }
    navigator.clipboard.writeText(url);
    toast({
      title: "URL copied",
      description: "Google Maps search URL has been copied to clipboard.",
    });
  };

  const handleOpenInMaps = () => {
    const url = generateSearchUrl();
    if (!url) {
      toast({
        title: "Enter a city first",
        description: "Please enter a city or region to open Google Maps.",
        variant: "destructive",
      });
      return;
    }
    window.open(url, "_blank");
  };

  const steps = [
    {
      icon: MapPin,
      title: "Search Google Maps",
      description: "Type city below, click 'Open Maps'",
    },
    {
      icon: MousePointerClick,
      title: "Pick a clinic",
      description: "Click any dental clinic in the list",
    },
    {
      icon: Link2,
      title: "Copy URL",
      description: "Copy the link from your browser bar",
    },
    {
      icon: ClipboardList,
      title: "Paste & save",
      description: "Use 'Quick Add' or the form to save it",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground mb-1">How to Add Leads</h2>
        <p className="text-sm text-muted-foreground">
          4 simple steps to save dental clinic contacts
        </p>
      </div>

      <div className="space-y-2">
        {steps.map((step, index) => (
          <div 
            key={index} 
            className="flex items-center gap-3 p-3 rounded-lg bg-background border"
          >
            <div className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground font-semibold text-xs shrink-0">
              {index + 1}
            </div>
            <div className="flex-1 min-w-0">
              <span className="font-medium text-sm text-foreground">{step.title}</span>
              <span className="text-xs text-muted-foreground ml-2">{step.description}</span>
            </div>
          </div>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Quick Search Helper</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="city-input" className="text-sm">City / Region</Label>
            <Input
              id="city-input"
              data-testid="input-helper-city"
              placeholder="e.g. Calgary, London, Sydney"
              value={currentCity}
              onChange={(e) => onCityChange(e.target.value)}
              className="min-h-11 text-base"
            />
          </div>

          {currentCity.trim() && (
            <div className="p-3 rounded-md bg-muted text-xs break-all font-mono text-muted-foreground">
              {generateSearchUrl()}
            </div>
          )}

          <div className="flex gap-2">
            <Button
              data-testid="button-copy-url"
              variant="outline"
              size="sm"
              onClick={handleCopySearchUrl}
              className="flex-1 gap-2 min-h-10"
              disabled={!currentCity.trim()}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy URL
            </Button>
            <Button
              data-testid="button-open-maps"
              size="sm"
              onClick={handleOpenInMaps}
              className="flex-1 gap-2 min-h-10"
              disabled={!currentCity.trim()}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Maps
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="p-4 rounded-lg border border-primary/20 bg-primary/5">
        <p className="text-xs text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Note:</strong> This tool uses manual data entry or the official Google Places API. 
          It does not scrape Google Maps to comply with Terms of Service.
        </p>
      </div>

      {config?.syncConfigured && (
        <div className="p-4 rounded-lg border border-green-500/20 bg-green-500/5">
          <div className="flex items-start gap-2">
            <CloudUpload className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">DentalLeadGenius Sync Active:</strong> All saved leads are automatically synced to your DentalLeadGenius account for campaigns.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
