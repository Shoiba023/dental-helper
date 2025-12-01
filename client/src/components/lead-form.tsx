import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Save, Building2, User, Phone, Mail, Globe, MapPin, Star, FileText } from "lucide-react";
import type { InsertLead } from "@shared/schema";

const formSchema = z.object({
  clinicName: z.string().min(1, "Clinic name is required"),
  contactPerson: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  website: z.string().url("Invalid URL").optional().or(z.literal("")),
  address: z.string().optional(),
  city: z.string().min(1, "City is required"),
  country: z.string().optional(),
  googleMapsUrl: z.string().min(1, "Google Maps URL is required"),
  rating: z.coerce.number().min(0).max(5).optional().nullable(),
  notes: z.string().optional(),
  source: z.string().default("Google Maps"),
});

type FormData = z.infer<typeof formSchema>;

interface LeadFormProps {
  onSubmit: (data: InsertLead) => void;
  isSubmitting: boolean;
  currentCity?: string;
}

export function LeadForm({ onSubmit, isSubmitting, currentCity }: LeadFormProps) {
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      clinicName: "",
      contactPerson: "",
      phone: "",
      email: "",
      website: "",
      address: "",
      city: currentCity || "",
      country: "",
      googleMapsUrl: "",
      rating: undefined,
      notes: "",
      source: "Google Maps",
    },
  });

  useEffect(() => {
    if (currentCity && !form.getValues("city")) {
      form.setValue("city", currentCity);
    }
  }, [currentCity, form]);

  const handleSubmit = (data: FormData) => {
    const submitData: InsertLead = {
      clinicName: data.clinicName,
      contactPerson: data.contactPerson || null,
      phone: data.phone || null,
      email: data.email || null,
      website: data.website || null,
      address: data.address || null,
      city: data.city,
      country: data.country || null,
      googleMapsUrl: data.googleMapsUrl,
      rating: data.rating ?? null,
      notes: data.notes || null,
      source: data.source || "Google Maps",
    };
    onSubmit(submitData);
    form.reset({
      clinicName: "",
      contactPerson: "",
      phone: "",
      email: "",
      website: "",
      address: "",
      city: currentCity || "",
      country: "",
      googleMapsUrl: "",
      rating: undefined,
      notes: "",
      source: "Google Maps",
    });
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-lg font-semibold flex items-center gap-2">
          <Building2 className="w-5 h-5 text-primary" />
          Add New Lead
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="clinicName" className="flex items-center gap-2">
                <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                Clinic Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="clinicName"
                data-testid="input-clinic-name"
                placeholder="Smile Dental Clinic"
                {...form.register("clinicName")}
              />
              {form.formState.errors.clinicName && (
                <p className="text-xs text-destructive">{form.formState.errors.clinicName.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="contactPerson" className="flex items-center gap-2">
                <User className="w-3.5 h-3.5 text-muted-foreground" />
                Contact Person
              </Label>
              <Input
                id="contactPerson"
                data-testid="input-contact-person"
                placeholder="Dr. John Smith"
                {...form.register("contactPerson")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone" className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                Phone
              </Label>
              <Input
                id="phone"
                data-testid="input-phone"
                placeholder="+1 555-123-4567"
                {...form.register("phone")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-muted-foreground" />
                Email
              </Label>
              <Input
                id="email"
                data-testid="input-email"
                type="email"
                placeholder="contact@clinic.com"
                {...form.register("email")}
              />
              {form.formState.errors.email && (
                <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="website" className="flex items-center gap-2">
                <Globe className="w-3.5 h-3.5 text-muted-foreground" />
                Website
              </Label>
              <Input
                id="website"
                data-testid="input-website"
                placeholder="https://clinic.com"
                {...form.register("website")}
              />
              {form.formState.errors.website && (
                <p className="text-xs text-destructive">{form.formState.errors.website.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="rating" className="flex items-center gap-2">
                <Star className="w-3.5 h-3.5 text-muted-foreground" />
                Rating (0-5)
              </Label>
              <Input
                id="rating"
                data-testid="input-rating"
                type="number"
                step="0.1"
                min="0"
                max="5"
                placeholder="4.5"
                {...form.register("rating")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="city" className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                City <span className="text-destructive">*</span>
              </Label>
              <Input
                id="city"
                data-testid="input-city"
                placeholder="Calgary"
                {...form.register("city")}
              />
              {form.formState.errors.city && (
                <p className="text-xs text-destructive">{form.formState.errors.city.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="country" className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                Country
              </Label>
              <Input
                id="country"
                data-testid="input-country"
                placeholder="Canada"
                {...form.register("country")}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="address" className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
              Address
            </Label>
            <Textarea
              id="address"
              data-testid="input-address"
              placeholder="123 Main Street, Suite 100"
              rows={2}
              {...form.register("address")}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="googleMapsUrl" className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-muted-foreground" />
              Google Maps URL <span className="text-destructive">*</span>
            </Label>
            <Input
              id="googleMapsUrl"
              data-testid="input-google-maps-url"
              placeholder="https://www.google.com/maps/place/..."
              {...form.register("googleMapsUrl")}
            />
            {form.formState.errors.googleMapsUrl && (
              <p className="text-xs text-destructive">{form.formState.errors.googleMapsUrl.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes" className="flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-muted-foreground" />
              Notes
            </Label>
            <Textarea
              id="notes"
              data-testid="input-notes"
              placeholder="Additional notes about this lead..."
              rows={3}
              {...form.register("notes")}
            />
          </div>

          <Button
            type="submit"
            data-testid="button-save-lead"
            disabled={isSubmitting}
            className="w-full sm:w-auto gap-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Save Lead
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
