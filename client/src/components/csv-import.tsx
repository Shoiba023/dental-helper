import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle, Loader2 } from "lucide-react";

interface ParsedLead {
  clinicName: string;
  contactPerson: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  city: string;
  country: string;
  googleMapsUrl: string;
  rating: number | null;
  notes: string;
  isValid: boolean;
  errors: string[];
}

type FieldName = 'clinicName' | 'contactPerson' | 'phone' | 'email' | 'website' | 'address' | 'city' | 'country' | 'googleMapsUrl' | 'rating' | 'notes';

const columnMappings: Record<string, FieldName> = {
  "clinic name": "clinicName",
  "clinicname": "clinicName",
  "clinic": "clinicName",
  "name": "clinicName",
  "contact person": "contactPerson",
  "contactperson": "contactPerson",
  "contact": "contactPerson",
  "phone": "phone",
  "telephone": "phone",
  "tel": "phone",
  "phone number": "phone",
  "email": "email",
  "e-mail": "email",
  "website": "website",
  "web": "website",
  "url": "website",
  "address": "address",
  "street": "address",
  "location": "address",
  "city": "city",
  "town": "city",
  "country": "country",
  "google maps url": "googleMapsUrl",
  "googlemapsurl": "googleMapsUrl",
  "google maps": "googleMapsUrl",
  "maps url": "googleMapsUrl",
  "mapsurl": "googleMapsUrl",
  "rating": "rating",
  "stars": "rating",
  "notes": "notes",
  "comments": "notes",
  "note": "notes",
};

function parseCSV(text: string): { headers: string[]; rows: string[][]; emptyRowCount: number } {
  const lines = text.split(/\r?\n/).filter(line => line.trim());
  if (lines.length === 0) return { headers: [], rows: [], emptyRowCount: 0 };

  const parseRow = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseRow(lines[0]);
  const allRows = lines.slice(1).map(parseRow);
  
  const isEmptyRow = (row: string[]): boolean => {
    return row.every(cell => !cell || cell.trim() === '');
  };
  
  const nonEmptyRows = allRows.filter(row => !isEmptyRow(row));
  const emptyRowCount = allRows.length - nonEmptyRows.length;

  return { headers, rows: nonEmptyRows, emptyRowCount };
}

function mapRow(headers: string[], row: string[]): ParsedLead {
  const lead: Record<string, string | number | null> = {
    clinicName: "",
    contactPerson: "",
    phone: "",
    email: "",
    website: "",
    address: "",
    city: "",
    country: "",
    googleMapsUrl: "",
    rating: null,
    notes: "",
  };
  const errors: string[] = [];

  headers.forEach((header, index) => {
    const normalizedHeader = header.toLowerCase().trim();
    const mappedField = columnMappings[normalizedHeader];
    if (mappedField && row[index]) {
      const value = row[index].trim();
      if (mappedField === 'rating') {
        const parsed = parseFloat(value);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 5) {
          lead.rating = parsed;
        }
      } else {
        lead[mappedField] = value;
      }
    }
  });

  if (!lead.clinicName) errors.push("Missing clinic name");
  if (!lead.city) errors.push("Missing city");
  if (!lead.googleMapsUrl) errors.push("Missing Google Maps URL");

  return {
    clinicName: lead.clinicName as string,
    contactPerson: lead.contactPerson as string,
    phone: lead.phone as string,
    email: lead.email as string,
    website: lead.website as string,
    address: lead.address as string,
    city: lead.city as string,
    country: lead.country as string,
    googleMapsUrl: lead.googleMapsUrl as string,
    rating: lead.rating as number | null,
    notes: lead.notes as string,
    isValid: errors.length === 0,
    errors,
  };
}

export function CSVImport() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [parsedLeads, setParsedLeads] = useState<ParsedLead[]>([]);
  const [importProgress, setImportProgress] = useState(0);
  const [isImporting, setIsImporting] = useState(false);
  const [skippedEmptyRows, setSkippedEmptyRows] = useState(0);

  const importMutation = useMutation({
    mutationFn: async (leads: ParsedLead[]) => {
      const results = [];
      for (let i = 0; i < leads.length; i++) {
        const lead = leads[i];
        try {
          const result = await apiRequest("POST", "/api/leads", {
            clinicName: lead.clinicName,
            contactPerson: lead.contactPerson || null,
            phone: lead.phone || null,
            email: lead.email || null,
            website: lead.website || null,
            address: lead.address || null,
            city: lead.city,
            country: lead.country || null,
            googleMapsUrl: lead.googleMapsUrl,
            rating: lead.rating,
            notes: lead.notes || null,
            source: "CSV Import",
            status: "new",
          });
          results.push(result);
        } catch (error) {
          console.error(`Failed to import lead ${i + 1}:`, error);
        }
        setImportProgress(Math.round(((i + 1) / leads.length) * 100));
      }
      return results;
    },
    onSuccess: (results) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      const skippedCount = parsedLeads.filter(l => !l.isValid).length;
      setPreviewOpen(false);
      setParsedLeads([]);
      setImportProgress(0);
      setIsImporting(false);
      setSkippedEmptyRows(0);
      
      let description = `Successfully imported ${results.length} lead${results.length === 1 ? '' : 's'}.`;
      if (skippedCount > 0 || skippedEmptyRows > 0) {
        const totalSkipped = skippedCount + skippedEmptyRows;
        description += ` Skipped ${totalSkipped} row${totalSkipped === 1 ? '' : 's'} (invalid or empty).`;
      }
      
      toast({
        title: "Import complete",
        description,
      });
    },
    onError: (error: Error) => {
      setIsImporting(false);
      toast({
        title: "Import failed",
        description: error.message || "Failed to import leads. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const { headers, rows, emptyRowCount } = parseCSV(text);
      
      setSkippedEmptyRows(emptyRowCount);
      
      if (rows.length === 0) {
        toast({
          title: "Empty file",
          description: emptyRowCount > 0 
            ? `The CSV file has ${emptyRowCount} empty row${emptyRowCount === 1 ? '' : 's'} but no valid data.`
            : "The CSV file appears to be empty or has no data rows.",
          variant: "destructive",
        });
        return;
      }

      const leads = rows.map(row => mapRow(headers, row));
      setParsedLeads(leads);
      setPreviewOpen(true);
    };
    reader.readAsText(file);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleImport = () => {
    const validLeads = parsedLeads.filter(lead => lead.isValid);

    if (validLeads.length === 0) {
      toast({
        title: "No valid leads",
        description: "No valid leads found to import. Please check your CSV file.",
        variant: "destructive",
      });
      return;
    }

    setIsImporting(true);
    setImportProgress(0);
    importMutation.mutate(validLeads);
  };

  const validCount = parsedLeads.filter(l => l.isValid).length;
  const invalidCount = parsedLeads.filter(l => !l.isValid).length;

  return (
    <>
      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-primary" />
            Bulk CSV Import
          </CardTitle>
          <CardDescription>
            Import multiple leads from a CSV file. Required columns: Clinic Name, City, Google Maps URL
          </CardDescription>
        </CardHeader>
        <CardContent>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileSelect}
            className="hidden"
            data-testid="input-csv-file"
          />
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            className="gap-2 min-h-11"
            data-testid="button-select-csv"
          >
            <Upload className="w-4 h-4" />
            Select CSV File
          </Button>
        </CardContent>
      </Card>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-primary" />
              Import Preview
            </DialogTitle>
            <DialogDescription>
              Review the leads before importing. Only valid leads will be imported.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-2 py-2">
            <Badge variant="outline" className="gap-1 bg-green-500/15 text-green-700 border-green-500/20">
              <CheckCircle className="w-3 h-3" />
              {validCount} ready to import
            </Badge>
            {invalidCount > 0 && (
              <Badge variant="outline" className="gap-1 bg-red-500/15 text-red-700 border-red-500/20">
                <AlertCircle className="w-3 h-3" />
                {invalidCount} missing required fields
              </Badge>
            )}
            {skippedEmptyRows > 0 && (
              <Badge variant="outline" className="gap-1 bg-gray-500/15 text-gray-600 border-gray-500/20">
                {skippedEmptyRows} empty row{skippedEmptyRows === 1 ? '' : 's'} skipped
              </Badge>
            )}
          </div>

          {isImporting && (
            <div className="space-y-2 py-2">
              <div className="flex items-center justify-between text-sm">
                <span>Importing leads...</span>
                <span>{importProgress}%</span>
              </div>
              <Progress value={importProgress} />
            </div>
          )}

          <div className="flex-1 overflow-auto border rounded-md">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-[50px]">Status</TableHead>
                  <TableHead>Clinic Name</TableHead>
                  <TableHead>City</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Issues</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {parsedLeads.map((lead, index) => (
                  <TableRow key={index} data-testid={`row-preview-${index}`}>
                    <TableCell>
                      {lead.isValid ? (
                        <CheckCircle className="w-4 h-4 text-green-600" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-500" />
                      )}
                    </TableCell>
                    <TableCell className="font-medium">{lead.clinicName || "-"}</TableCell>
                    <TableCell>{lead.city || "-"}</TableCell>
                    <TableCell>{lead.phone || "-"}</TableCell>
                    <TableCell>{lead.email || "-"}</TableCell>
                    <TableCell>
                      {lead.errors.length > 0 ? (
                        <span className="text-xs text-red-600">{lead.errors.join(", ")}</span>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <DialogFooter className="gap-2 flex-col sm:flex-row">
            <Button
              variant="outline"
              onClick={() => setPreviewOpen(false)}
              disabled={isImporting}
              data-testid="button-cancel-import"
              className="min-h-11 w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              onClick={handleImport}
              disabled={isImporting || validCount === 0}
              data-testid="button-confirm-import"
              className="min-h-11 w-full sm:w-auto"
            >
              {isImporting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Importing...
                </>
              ) : (
                `Import ${validCount} Lead${validCount === 1 ? '' : 's'}`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
