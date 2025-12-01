import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2, Save, Building2, User, Phone, Mail, Globe, MapPin, Star, FileText, AlertTriangle, AlertCircle } from "lucide-react";
import type { InsertLead, Lead } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";

const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const phoneRegex = /^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/;

function formatPhoneNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 0) return '';
  
  if (value.startsWith('+')) {
    if (digits.length <= 1) return `+${digits}`;
    if (digits.length <= 4) return `+${digits}`;
    if (digits.length <= 7) return `+${digits.slice(0, -3)} ${digits.slice(-3)}`;
    if (digits.length <= 10) return `+${digits.slice(0, -6)} ${digits.slice(-6, -3)}-${digits.slice(-3)}`;
    return `+${digits.slice(0, -10)} (${digits.slice(-10, -7)}) ${digits.slice(-7, -4)}-${digits.slice(-4)}`;
  }
  
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  return `+${digits.slice(0, -10)} (${digits.slice(-10, -7)}) ${digits.slice(-7, -4)}-${digits.slice(-4)}`;
}

const formSchema = z.object({
  clinicName: z.string().min(1, "Clinic name is required"),
  contactPerson: z.string().optional(),
  phone: z.string()
    .refine((val) => !val || phoneRegex.test(val), {
      message: "Invalid phone number format",
    })
    .optional(),
  email: z.string()
    .refine((val) => !val || emailRegex.test(val), {
      message: "Please enter a valid email address",
    })
    .optional()
    .or(z.literal("")),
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
  const [duplicateWarningOpen, setDuplicateWarningOpen] = useState(false);
  const [duplicateLead, setDuplicateLead] = useState<Lead | null>(null);
  const [pendingSubmitData, setPendingSubmitData] = useState<InsertLead | null>(null);
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);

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

  const resetForm = () => {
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

  const handleSubmit = async (data: FormData) => {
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

    setIsCheckingDuplicate(true);
    try {
      const response = await apiRequest("POST", "/api/leads/check-duplicate", {
        phone: submitData.phone,
        website: submitData.website,
        googleMapsUrl: submitData.googleMapsUrl,
      });
      const result = await response.json();

      if (result.isDuplicate && result.existingLead) {
        setDuplicateLead(result.existingLead);
        setPendingSubmitData(submitData);
        setDuplicateWarningOpen(true);
        setIsCheckingDuplicate(false);
        return;
      }

      onSubmit(submitData);
      resetForm();
    } catch (error) {
      onSubmit(submitData);
      resetForm();
    } finally {
      setIsCheckingDuplicate(false);
    }
  };

  const handleProceedWithDuplicate = () => {
    if (pendingSubmitData) {
      onSubmit(pendingSubmitData);
      resetForm();
    }
    setDuplicateWarningOpen(false);
    setDuplicateLead(null);
    setPendingSubmitData(null);
  };

  const handleCancelDuplicate = () => {
    setDuplicateWarningOpen(false);
    setDuplicateLead(null);
    setPendingSubmitData(null);
  };

  const isProcessing = isSubmitting || isCheckingDuplicate;

  return (
    <>
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <Building2 className="w-5 h-5 text-primary" />
            Add New Lead
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
              <div className="space-y-2">
                <Label htmlFor="clinicName" className="flex items-center gap-2 text-sm md:text-base">
                  <Building2 className="w-4 h-4 text-muted-foreground" />
                  Clinic Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="clinicName"
                  data-testid="input-clinic-name"
                  placeholder="Smile Dental Clinic"
                  aria-invalid={!!form.formState.errors.clinicName}
                  className={`min-h-11 text-base input-smooth ${form.formState.errors.clinicName ? 'border-destructive focus:ring-destructive/20' : ''}`}
                  {...form.register("clinicName")}
                />
                {form.formState.errors.clinicName && (
                  <div className="error-message">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{form.formState.errors.clinicName.message}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="contactPerson" className="flex items-center gap-2 text-sm md:text-base">
                  <User className="w-4 h-4 text-muted-foreground" />
                  Contact Person
                </Label>
                <Input
                  id="contactPerson"
                  data-testid="input-contact-person"
                  placeholder="Dr. John Smith"
                  className="min-h-11 text-base"
                  {...form.register("contactPerson")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone" className="flex items-center gap-2 text-sm md:text-base">
                  <Phone className="w-4 h-4 text-muted-foreground" />
                  Phone
                </Label>
                <Input
                  id="phone"
                  data-testid="input-phone"
                  placeholder="+1 (555) 123-4567"
                  className={`min-h-11 text-base input-smooth ${form.formState.errors.phone ? 'border-destructive focus:ring-destructive/20' : ''}`}
                  {...form.register("phone")}
                  onChange={(e) => {
                    const formatted = formatPhoneNumber(e.target.value);
                    form.setValue("phone", formatted, { shouldValidate: true });
                  }}
                />
                {form.formState.errors.phone && (
                  <div className="error-message">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{form.formState.errors.phone.message}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email" className="flex items-center gap-2 text-sm md:text-base">
                  <Mail className="w-4 h-4 text-muted-foreground" />
                  Email
                </Label>
                <Input
                  id="email"
                  data-testid="input-email"
                  type="email"
                  placeholder="contact@clinic.com"
                  className={`min-h-11 text-base input-smooth ${form.formState.errors.email ? 'border-destructive focus:ring-destructive/20' : ''}`}
                  {...form.register("email")}
                />
                {form.formState.errors.email && (
                  <div className="error-message">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{form.formState.errors.email.message}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="website" className="flex items-center gap-2 text-sm md:text-base">
                  <Globe className="w-4 h-4 text-muted-foreground" />
                  Website
                </Label>
                <Input
                  id="website"
                  data-testid="input-website"
                  placeholder="https://clinic.com"
                  className={`min-h-11 text-base input-smooth ${form.formState.errors.website ? 'border-destructive focus:ring-destructive/20' : ''}`}
                  {...form.register("website")}
                />
                {form.formState.errors.website && (
                  <div className="error-message">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{form.formState.errors.website.message}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="rating" className="flex items-center gap-2 text-sm md:text-base">
                  <Star className="w-4 h-4 text-muted-foreground" />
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
                  className="min-h-11 text-base"
                  {...form.register("rating")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="city" className="flex items-center gap-2 text-sm md:text-base">
                  <MapPin className="w-4 h-4 text-muted-foreground" />
                  City <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="city"
                  data-testid="input-city"
                  placeholder="Calgary"
                  aria-invalid={!!form.formState.errors.city}
                  className={`min-h-11 text-base input-smooth ${form.formState.errors.city ? 'border-destructive focus:ring-destructive/20' : ''}`}
                  {...form.register("city")}
                />
                {form.formState.errors.city && (
                  <div className="error-message">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{form.formState.errors.city.message}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="country" className="flex items-center gap-2 text-sm md:text-base">
                  <MapPin className="w-4 h-4 text-muted-foreground" />
                  Country
                </Label>
                <Input
                  id="country"
                  data-testid="input-country"
                  placeholder="Canada"
                  className="min-h-11 text-base"
                  {...form.register("country")}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address" className="flex items-center gap-2 text-sm md:text-base">
                <MapPin className="w-4 h-4 text-muted-foreground" />
                Address
              </Label>
              <Textarea
                id="address"
                data-testid="input-address"
                placeholder="123 Main Street, Suite 100"
                rows={2}
                className="min-h-[60px] text-base"
                {...form.register("address")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="googleMapsUrl" className="flex items-center gap-2 text-sm md:text-base">
                <Globe className="w-4 h-4 text-muted-foreground" />
                Google Maps URL <span className="text-destructive">*</span>
              </Label>
              <Input
                id="googleMapsUrl"
                data-testid="input-google-maps-url"
                placeholder="https://www.google.com/maps/place/..."
                aria-invalid={!!form.formState.errors.googleMapsUrl}
                className={`min-h-11 text-base input-smooth ${form.formState.errors.googleMapsUrl ? 'border-destructive focus:ring-destructive/20' : ''}`}
                {...form.register("googleMapsUrl")}
              />
              {form.formState.errors.googleMapsUrl && (
                <div className="error-message">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{form.formState.errors.googleMapsUrl.message}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes" className="flex items-center gap-2 text-sm md:text-base">
                <FileText className="w-4 h-4 text-muted-foreground" />
                Notes
              </Label>
              <Textarea
                id="notes"
                data-testid="input-notes"
                placeholder="Additional notes about this lead..."
                rows={3}
                className="min-h-[80px] text-base"
                {...form.register("notes")}
              />
            </div>

            <Button
              type="submit"
              data-testid="button-save-lead"
              disabled={isProcessing}
              size="lg"
              className="w-full sm:w-auto gap-2 min-h-12 text-base"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isCheckingDuplicate ? "Checking..." : "Saving..."}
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

      <AlertDialog open={duplicateWarningOpen} onOpenChange={setDuplicateWarningOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Potential Duplicate Found
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                A similar lead already exists in your database:
              </p>
              {duplicateLead && (
                <div className="bg-muted p-3 rounded-md space-y-1 text-sm">
                  <p><strong>Clinic:</strong> {duplicateLead.clinicName}</p>
                  <p><strong>City:</strong> {duplicateLead.city}</p>
                  {duplicateLead.phone && <p><strong>Phone:</strong> {duplicateLead.phone}</p>}
                  {duplicateLead.website && <p><strong>Website:</strong> {duplicateLead.website}</p>}
                </div>
              )}
              <p>
                Would you like to save this lead anyway?
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelDuplicate} data-testid="button-cancel-duplicate">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleProceedWithDuplicate} data-testid="button-proceed-duplicate">
              Save Anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
