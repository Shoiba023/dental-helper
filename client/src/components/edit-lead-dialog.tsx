import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Building2, User, Phone, Mail, Globe, MapPin, Star, FileText } from "lucide-react";
import type { Lead, LeadStatus } from "@shared/schema";
import { leadStatuses } from "@shared/schema";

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
  status: z.enum(leadStatuses),
});

type FormData = z.infer<typeof formSchema>;

interface EditLeadDialogProps {
  lead: Lead | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (id: number, data: Partial<FormData>) => void;
  isSubmitting: boolean;
}

const statusLabels: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  not_interested: "Not Interested",
};

export function EditLeadDialog({ lead, open, onOpenChange, onSubmit, isSubmitting }: EditLeadDialogProps) {
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      clinicName: "",
      contactPerson: "",
      phone: "",
      email: "",
      website: "",
      address: "",
      city: "",
      country: "",
      googleMapsUrl: "",
      rating: undefined,
      notes: "",
      status: "new",
    },
  });

  useEffect(() => {
    if (lead && open) {
      form.reset({
        clinicName: lead.clinicName,
        contactPerson: lead.contactPerson || "",
        phone: lead.phone || "",
        email: lead.email || "",
        website: lead.website || "",
        address: lead.address || "",
        city: lead.city,
        country: lead.country || "",
        googleMapsUrl: lead.googleMapsUrl,
        rating: lead.rating ?? undefined,
        notes: lead.notes || "",
        status: (lead.status as LeadStatus) || "new",
      });
    }
  }, [lead, open, form]);

  const handleSubmit = (data: FormData) => {
    if (lead) {
      onSubmit(lead.id, data);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-primary" />
            Edit Lead
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="edit-clinicName" className="flex items-center gap-2 text-sm">
                <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                Clinic Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="edit-clinicName"
                data-testid="input-edit-clinic-name"
                placeholder="Smile Dental Clinic"
                className="min-h-11 text-base"
                {...form.register("clinicName")}
              />
              {form.formState.errors.clinicName && (
                <p className="text-xs text-destructive">{form.formState.errors.clinicName.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-contactPerson" className="flex items-center gap-2 text-sm">
                <User className="w-3.5 h-3.5 text-muted-foreground" />
                Contact Person
              </Label>
              <Input
                id="edit-contactPerson"
                data-testid="input-edit-contact-person"
                placeholder="Dr. John Smith"
                className="min-h-11 text-base"
                {...form.register("contactPerson")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-phone" className="flex items-center gap-2 text-sm">
                <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                Phone
              </Label>
              <Input
                id="edit-phone"
                data-testid="input-edit-phone"
                placeholder="+1 (555) 123-4567"
                className="min-h-11 text-base"
                {...form.register("phone")}
                onChange={(e) => {
                  const formatted = formatPhoneNumber(e.target.value);
                  form.setValue("phone", formatted, { shouldValidate: true });
                }}
              />
              {form.formState.errors.phone && (
                <p className="text-xs text-destructive">{form.formState.errors.phone.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-email" className="flex items-center gap-2 text-sm">
                <Mail className="w-3.5 h-3.5 text-muted-foreground" />
                Email
              </Label>
              <Input
                id="edit-email"
                data-testid="input-edit-email"
                type="email"
                placeholder="contact@clinic.com"
                className="min-h-11 text-base"
                {...form.register("email")}
              />
              {form.formState.errors.email && (
                <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-website" className="flex items-center gap-2 text-sm">
                <Globe className="w-3.5 h-3.5 text-muted-foreground" />
                Website
              </Label>
              <Input
                id="edit-website"
                data-testid="input-edit-website"
                placeholder="https://clinic.com"
                className="min-h-11 text-base"
                {...form.register("website")}
              />
              {form.formState.errors.website && (
                <p className="text-xs text-destructive">{form.formState.errors.website.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-rating" className="flex items-center gap-2 text-sm">
                <Star className="w-3.5 h-3.5 text-muted-foreground" />
                Rating (0-5)
              </Label>
              <Input
                id="edit-rating"
                data-testid="input-edit-rating"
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
              <Label htmlFor="edit-city" className="flex items-center gap-2 text-sm">
                <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                City <span className="text-destructive">*</span>
              </Label>
              <Input
                id="edit-city"
                data-testid="input-edit-city"
                placeholder="Calgary"
                className="min-h-11 text-base"
                {...form.register("city")}
              />
              {form.formState.errors.city && (
                <p className="text-xs text-destructive">{form.formState.errors.city.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-country" className="flex items-center gap-2 text-sm">
                <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                Country
              </Label>
              <Input
                id="edit-country"
                data-testid="input-edit-country"
                placeholder="Canada"
                className="min-h-11 text-base"
                {...form.register("country")}
              />
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="edit-status" className="text-sm">Status</Label>
              <Select
                value={form.watch("status")}
                onValueChange={(value) => form.setValue("status", value as LeadStatus)}
              >
                <SelectTrigger data-testid="select-edit-status" className="min-h-11 text-base">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {leadStatuses.map((status) => (
                    <SelectItem key={status} value={status} data-testid={`option-status-${status}`}>
                      {statusLabels[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-address" className="flex items-center gap-2 text-sm">
              <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
              Address
            </Label>
            <Textarea
              id="edit-address"
              data-testid="input-edit-address"
              placeholder="123 Main Street, Suite 100"
              rows={2}
              className="min-h-[60px] text-base"
              {...form.register("address")}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-googleMapsUrl" className="flex items-center gap-2 text-sm">
              <Globe className="w-3.5 h-3.5 text-muted-foreground" />
              Google Maps URL <span className="text-destructive">*</span>
            </Label>
            <Input
              id="edit-googleMapsUrl"
              data-testid="input-edit-google-maps-url"
              placeholder="https://www.google.com/maps/place/..."
              className="min-h-11 text-base"
              {...form.register("googleMapsUrl")}
            />
            {form.formState.errors.googleMapsUrl && (
              <p className="text-xs text-destructive">{form.formState.errors.googleMapsUrl.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-notes" className="flex items-center gap-2 text-sm">
              <FileText className="w-3.5 h-3.5 text-muted-foreground" />
              Notes
            </Label>
            <Textarea
              id="edit-notes"
              data-testid="input-edit-notes"
              placeholder="Additional notes about this lead..."
              rows={3}
              className="min-h-[80px] text-base"
              {...form.register("notes")}
            />
          </div>

          <DialogFooter className="gap-2 flex-col sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              data-testid="button-cancel-edit"
              className="min-h-11 w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              data-testid="button-save-edit"
              className="min-h-11 w-full sm:w-auto"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
