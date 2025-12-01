import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ClipboardPaste, Zap, Save, Loader2, X } from "lucide-react";
import type { InsertLead } from "@shared/schema";

interface ExtractedData {
  clinicName: string;
  city: string;
  address: string;
  googleMapsUrl: string;
}

function extractFromGoogleMapsUrl(url: string): ExtractedData | null {
  try {
    if (!url.includes("google.com/maps") && !url.includes("maps.google.com")) {
      return null;
    }

    let clinicName = "";
    let city = "";
    let address = "";
    
    const placeMatch = url.match(/place\/([^/@]+)/);
    if (placeMatch) {
      const placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, " "));
      clinicName = placeName
        .split(",")[0]
        .replace(/-/g, " ")
        .replace(/\b\w/g, c => c.toUpperCase())
        .trim();
      
      const parts = placeName.split(",");
      if (parts.length > 1) {
        city = parts[parts.length - 1].trim().replace(/\b\w/g, c => c.toUpperCase());
      }
      if (parts.length > 2) {
        address = parts.slice(0, -1).join(",").trim();
      }
    }

    const searchMatch = url.match(/search\/([^/@]+)/);
    if (searchMatch && !clinicName) {
      const searchTerm = decodeURIComponent(searchMatch[1].replace(/\+/g, " "));
      clinicName = searchTerm
        .replace(/dentist(s)?\s*(in|near)?\s*/gi, "")
        .replace(/\b\w/g, c => c.toUpperCase())
        .trim();
    }

    return {
      clinicName,
      city,
      address,
      googleMapsUrl: url.trim(),
    };
  } catch {
    return null;
  }
}

interface QuickAddProps {
  currentCity?: string;
}

export function QuickAdd({ currentCity }: QuickAddProps) {
  const { toast } = useToast();
  const [pastedUrl, setPastedUrl] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    clinicName: "",
    contactPerson: "",
    phone: "",
    email: "",
    website: "",
    address: "",
    city: "",
    country: "",
    googleMapsUrl: "",
    rating: "",
    notes: "",
  });

  const createLeadMutation = useMutation({
    mutationFn: async (lead: InsertLead) => {
      return apiRequest("POST", "/api/leads", lead);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      setDialogOpen(false);
      setPastedUrl("");
      setFormData({
        clinicName: "",
        contactPerson: "",
        phone: "",
        email: "",
        website: "",
        address: "",
        city: "",
        country: "",
        googleMapsUrl: "",
        rating: "",
        notes: "",
      });
      toast({
        title: "Lead saved",
        description: "The dental clinic lead has been added successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error saving lead",
        description: error.message || "Failed to save the lead. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handlePasteAndExtract = () => {
    if (!pastedUrl.trim()) {
      toast({
        title: "No URL provided",
        description: "Please paste a Google Maps URL first.",
        variant: "destructive",
      });
      return;
    }

    const extracted = extractFromGoogleMapsUrl(pastedUrl);
    if (!extracted) {
      toast({
        title: "Invalid URL",
        description: "Please paste a valid Google Maps URL.",
        variant: "destructive",
      });
      return;
    }

    setFormData({
      clinicName: extracted.clinicName,
      contactPerson: "",
      phone: "",
      email: "",
      website: "",
      address: extracted.address,
      city: extracted.city || currentCity || "",
      country: "",
      googleMapsUrl: extracted.googleMapsUrl,
      rating: "",
      notes: "",
    });
    setDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!formData.clinicName.trim()) {
      toast({
        title: "Clinic name required",
        description: "Please enter the clinic name.",
        variant: "destructive",
      });
      return;
    }
    if (!formData.city.trim()) {
      toast({
        title: "City required",
        description: "Please enter the city.",
        variant: "destructive",
      });
      return;
    }
    if (!formData.googleMapsUrl.trim()) {
      toast({
        title: "Google Maps URL required",
        description: "Please provide a Google Maps URL.",
        variant: "destructive",
      });
      return;
    }

    const ratingValue = formData.rating ? parseFloat(formData.rating) : null;

    createLeadMutation.mutate({
      clinicName: formData.clinicName,
      city: formData.city,
      googleMapsUrl: formData.googleMapsUrl,
      status: "new",
      email: formData.email || null,
      website: formData.website || null,
      rating: ratingValue,
    });
  };

  const updateField = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <>
      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-500" />
            Quick Add from URL
          </CardTitle>
          <CardDescription>
            Paste a Google Maps URL to auto-extract clinic information
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <ClipboardPaste className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                data-testid="input-quick-add-url"
                placeholder="Paste Google Maps URL here..."
                value={pastedUrl}
                onChange={(e) => setPastedUrl(e.target.value)}
                className="pl-10 min-h-11 text-base"
              />
            </div>
            <Button
              data-testid="button-extract-url"
              onClick={handlePasteAndExtract}
              className="gap-2 whitespace-nowrap min-h-11"
            >
              <Zap className="w-4 h-4" />
              Extract & Add
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-500" />
              Review & Complete Lead
            </DialogTitle>
            <DialogDescription>
              We extracted what we could. Please fill in any missing fields.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="quick-clinic-name" className="text-sm">Clinic Name <span className="text-destructive">*</span></Label>
                <Input
                  id="quick-clinic-name"
                  data-testid="input-quick-clinic-name"
                  value={formData.clinicName}
                  onChange={(e) => updateField("clinicName", e.target.value)}
                  placeholder="Clinic name"
                  className="min-h-11 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-contact-person" className="text-sm">Contact Person</Label>
                <Input
                  id="quick-contact-person"
                  data-testid="input-quick-contact-person"
                  value={formData.contactPerson}
                  onChange={(e) => updateField("contactPerson", e.target.value)}
                  placeholder="Dr. John Smith"
                  className="min-h-11 text-base"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="quick-phone" className="text-sm">Phone</Label>
                <Input
                  id="quick-phone"
                  data-testid="input-quick-phone"
                  value={formData.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                  placeholder="+1 555-123-4567"
                  className="min-h-11 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-email" className="text-sm">Email</Label>
                <Input
                  id="quick-email"
                  data-testid="input-quick-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="contact@clinic.com"
                  className="min-h-11 text-base"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="quick-website" className="text-sm">Website</Label>
                <Input
                  id="quick-website"
                  data-testid="input-quick-website"
                  value={formData.website}
                  onChange={(e) => updateField("website", e.target.value)}
                  placeholder="https://clinic.com"
                  className="min-h-11 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-rating" className="text-sm">Rating (0-5)</Label>
                <Input
                  id="quick-rating"
                  data-testid="input-quick-rating"
                  type="number"
                  min="0"
                  max="5"
                  step="0.1"
                  value={formData.rating}
                  onChange={(e) => updateField("rating", e.target.value)}
                  placeholder="4.5"
                  className="min-h-11 text-base"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="quick-address" className="text-sm">Address</Label>
              <Input
                id="quick-address"
                data-testid="input-quick-address"
                value={formData.address}
                onChange={(e) => updateField("address", e.target.value)}
                placeholder="123 Main Street"
                className="min-h-11 text-base"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="quick-city" className="text-sm">City <span className="text-destructive">*</span></Label>
                <Input
                  id="quick-city"
                  data-testid="input-quick-city"
                  value={formData.city}
                  onChange={(e) => updateField("city", e.target.value)}
                  placeholder="Calgary"
                  className="min-h-11 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-country" className="text-sm">Country</Label>
                <Input
                  id="quick-country"
                  data-testid="input-quick-country"
                  value={formData.country}
                  onChange={(e) => updateField("country", e.target.value)}
                  placeholder="Canada"
                  className="min-h-11 text-base"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="quick-maps-url" className="text-sm">Google Maps URL <span className="text-destructive">*</span></Label>
              <Input
                id="quick-maps-url"
                data-testid="input-quick-maps-url"
                value={formData.googleMapsUrl}
                onChange={(e) => updateField("googleMapsUrl", e.target.value)}
                placeholder="https://www.google.com/maps/place/..."
                className="min-h-11 text-base"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="quick-notes" className="text-sm">Notes</Label>
              <Textarea
                id="quick-notes"
                data-testid="input-quick-notes"
                value={formData.notes}
                onChange={(e) => updateField("notes", e.target.value)}
                placeholder="Additional notes..."
                rows={2}
                className="min-h-[60px] text-base"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 flex-col sm:flex-row">
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={createLeadMutation.isPending}
              data-testid="button-quick-cancel"
              className="min-h-11 w-full sm:w-auto"
            >
              <X className="w-4 h-4 mr-2" />
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={createLeadMutation.isPending}
              data-testid="button-quick-save"
              className="min-h-11 w-full sm:w-auto"
            >
              {createLeadMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Save Lead
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
