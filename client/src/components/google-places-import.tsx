import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Loader2, Sparkles, Search, CloudDownload } from "lucide-react";

interface GooglePlacesImportProps {
  currentCity?: string;
}

export function GooglePlacesImport({ currentCity }: GooglePlacesImportProps) {
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState(currentCity || "");

  const importMutation = useMutation({
    mutationFn: async ({ query, city }: { query: string; city: string }) => {
      const response = await apiRequest("POST", "/api/import/google-places", { query, city });
      return response.json();
    },
    onSuccess: (data: { count: number; message: string }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "Import successful",
        description: `Imported ${data.count} leads from Google Places API.`,
      });
      setQuery("");
    },
    onError: (error: Error) => {
      toast({
        title: "Import failed",
        description: error.message || "Failed to import leads from Google Places.",
        variant: "destructive",
      });
    },
  });

  const handleImport = () => {
    if (!query.trim()) {
      toast({
        title: "Enter a search query",
        description: "Please enter a search query like 'dentist' or 'dental clinic'.",
        variant: "destructive",
      });
      return;
    }
    if (!city.trim()) {
      toast({
        title: "Enter a city",
        description: "Please enter a city to search in.",
        variant: "destructive",
      });
      return;
    }
    importMutation.mutate({ query: query.trim(), city: city.trim() });
  };

  return (
    <Card className="mb-6 border-primary/20 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" />
          Google Places API Import
        </CardTitle>
        <CardDescription className="text-xs">
          Automatically fetch dental clinic leads using the official Google Places API
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="import-query" className="text-xs">Search Query</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="import-query"
                data-testid="input-import-query"
                placeholder="dentist, dental clinic..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="import-city" className="text-xs">City</Label>
            <Input
              id="import-city"
              data-testid="input-import-city"
              placeholder="Calgary, London..."
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <Button
              data-testid="button-import-places"
              onClick={handleImport}
              disabled={importMutation.isPending || !query.trim() || !city.trim()}
              className="gap-2 w-full sm:w-auto"
            >
              {importMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <CloudDownload className="w-4 h-4" />
                  Fetch Leads
                </>
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
