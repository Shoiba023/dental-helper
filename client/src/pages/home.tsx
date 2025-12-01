import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { InstructionsPanel } from "@/components/instructions-panel";
import { LeadForm } from "@/components/lead-form";
import { LeadsTable } from "@/components/leads-table";
import { GooglePlacesImport } from "@/components/google-places-import";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MapPin, Download, Search, Loader2 } from "lucide-react";
import type { Lead, InsertLead } from "@shared/schema";

export default function Home() {
  const { toast } = useToast();
  const [searchFilter, setSearchFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [currentCity, setCurrentCity] = useState("");

  const { data: leads = [], isLoading: leadsLoading } = useQuery<Lead[]>({
    queryKey: ["/api/leads"],
  });

  const { data: config } = useQuery<{ hasGoogleApiKey: boolean }>({
    queryKey: ["/api/config"],
  });

  const createLeadMutation = useMutation({
    mutationFn: async (lead: InsertLead) => {
      return apiRequest("POST", "/api/leads", lead);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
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

  const handleExportCSV = () => {
    window.open("/api/leads/export.csv", "_blank");
  };

  const filteredLeads = leads.filter((lead) => {
    const matchesSearch = searchFilter === "" || 
      lead.clinicName.toLowerCase().includes(searchFilter.toLowerCase());
    const matchesCity = cityFilter === "" || 
      lead.city.toLowerCase().includes(cityFilter.toLowerCase());
    return matchesSearch && matchesCity;
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="px-6 py-4 flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
            <MapPin className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-foreground">Dental Maps Lead Helper</h1>
            <p className="text-sm text-muted-foreground">Collect and organize dental clinic leads</p>
          </div>
        </div>
      </header>

      <div className="flex flex-col lg:flex-row min-h-[calc(100vh-73px)]">
        <aside className="w-full lg:w-[400px] border-b lg:border-b-0 lg:border-r bg-muted/30 p-6 lg:sticky lg:top-0 lg:h-[calc(100vh-73px)] lg:overflow-y-auto">
          <InstructionsPanel 
            currentCity={currentCity} 
            onCityChange={setCurrentCity} 
          />
        </aside>

        <main className="flex-1 p-6 overflow-auto">
          {config?.hasGoogleApiKey && (
            <GooglePlacesImport currentCity={currentCity} />
          )}

          <LeadForm 
            onSubmit={(data) => createLeadMutation.mutate(data)}
            isSubmitting={createLeadMutation.isPending}
            currentCity={currentCity}
          />

          <div className="mt-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
              <h2 className="text-lg font-semibold text-foreground">Saved Leads</h2>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    data-testid="input-search-leads"
                    placeholder="Search clinics..."
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    className="pl-9 w-full sm:w-[200px]"
                  />
                </div>
                <div className="relative flex-1 sm:flex-initial">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    data-testid="input-filter-city"
                    placeholder="Filter by city..."
                    value={cityFilter}
                    onChange={(e) => setCityFilter(e.target.value)}
                    className="pl-9 w-full sm:w-[180px]"
                  />
                </div>
                <Button
                  data-testid="button-export-csv"
                  variant="outline"
                  onClick={handleExportCSV}
                  disabled={leads.length === 0}
                  className="gap-2"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </Button>
              </div>
            </div>

            {leadsLoading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <LeadsTable leads={filteredLeads} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
