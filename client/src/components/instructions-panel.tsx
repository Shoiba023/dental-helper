import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Copy, ExternalLink, MapPin, ClipboardList, MousePointerClick, Link2 } from "lucide-react";

interface InstructionsPanelProps {
  currentCity: string;
  onCityChange: (city: string) => void;
}

export function InstructionsPanel({ currentCity, onCityChange }: InstructionsPanelProps) {
  const { toast } = useToast();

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
      title: "Open Google Maps",
      description: "Search for 'dentist in {city}' on Google Maps",
    },
    {
      icon: MousePointerClick,
      title: "Click on a clinic",
      description: "Select a dental clinic from the search results",
    },
    {
      icon: Link2,
      title: "Copy the URL",
      description: "Copy the Google Maps URL from your browser",
    },
    {
      icon: ClipboardList,
      title: "Paste into form",
      description: "Fill in the lead form on the right panel",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground mb-2">How to Use</h2>
        <p className="text-sm text-muted-foreground">
          Follow these steps to manually collect dental clinic leads from Google Maps.
        </p>
      </div>

      <div className="space-y-3">
        {steps.map((step, index) => (
          <div 
            key={index} 
            className="flex items-start gap-3 p-3 rounded-lg bg-background border"
          >
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-semibold text-sm shrink-0">
              {index + 1}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <step.icon className="w-4 h-4 text-primary shrink-0" />
                <span className="font-medium text-sm text-foreground">{step.title}</span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">{step.description}</p>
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
              className="flex-1 gap-2"
              disabled={!currentCity.trim()}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy URL
            </Button>
            <Button
              data-testid="button-open-maps"
              size="sm"
              onClick={handleOpenInMaps}
              className="flex-1 gap-2"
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
    </div>
  );
}
