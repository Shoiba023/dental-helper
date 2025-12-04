import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { InstructionsPanel } from "@/components/instructions-panel";
import { LeadForm } from "@/components/lead-form";
import { LeadsTable } from "@/components/leads-table";
import { GooglePlacesImport } from "@/components/google-places-import";
import { EditLeadDialog } from "@/components/edit-lead-dialog";
import { CSVImport } from "@/components/csv-import";
import { QuickAdd } from "@/components/quick-add";
import { AutomationDashboard } from "@/components/automation-dashboard";
import { EmailEnrichmentPanel } from "@/components/email-enrichment-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MapPin, Download, Search, RefreshCw, CloudUpload } from "lucide-react";
import { LoadingOverlay, Spinner } from "@/components/ui/spinner";
import type { Lead, InsertLead, LeadStatus } from "@shared/schema";
import { leadStatuses } from "@shared/schema";

const statusLabels: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  not_interested: "Not Interested",
};

export default function Home() {
  const { toast } = useToast();
  const [searchFilter, setSearchFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentCity, setCurrentCity] = useState("");
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  const { data: leads = [], isLoading: leadsLoading } = useQuery<Lead[]>({
    queryKey: ["/api/leads"],
  });

  const { data: config } = useQuery<{ hasGoogleApiKey: boolean; syncConfigured: boolean }>({
    queryKey: ["/api/config"],
  });

  const syncAllMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/leads/sync-all");
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "Sync complete",
        description: data.message || `Synced ${data.totalSynced || 0} leads to DentalLeadGenius`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Sync failed",
        description: error.message || "Failed to sync leads to DentalLeadGenius",
        variant: "destructive",
      });
    },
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

  const updateLeadMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<InsertLead> }) => {
      return apiRequest("PUT", `/api/leads/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      setEditDialogOpen(false);
      setEditingLead(null);
      toast({
        title: "Lead updated",
        description: "The lead has been updated successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error updating lead",
        description: error.message || "Failed to update the lead. Please try again.",
        variant: "destructive",
      });
    },
  });

  const deleteLeadMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest("DELETE", `/api/leads/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "Lead deleted",
        description: "The lead has been removed successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error deleting lead",
        description: error.message || "Failed to delete the lead. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleEditLead = (lead: Lead) => {
    setEditingLead(lead);
    setEditDialogOpen(true);
  };

  const handleDeleteLead = (id: number) => {
    deleteLeadMutation.mutate(id);
  };

  const handleStatusChange = (id: number, status: LeadStatus) => {
    updateLeadMutation.mutate({ id, data: { status } });
  };

  const handleEditSubmit = (id: number, data: Partial<InsertLead>) => {
    updateLeadMutation.mutate({ id, data });
  };

  const handleExportCSV = () => {
    window.open("/api/leads/export.csv", "_blank");
  };

  const filteredLeads = leads.filter((lead) => {
    const matchesSearch = searchFilter === "" || 
      lead.clinicName.toLowerCase().includes(searchFilter.toLowerCase());
    const matchesCity = cityFilter === "" || 
      lead.city.toLowerCase().includes(cityFilter.toLowerCase());
    const matchesStatus = statusFilter === "all" || lead.status === statusFilter;
    return matchesSearch && matchesCity && matchesStatus;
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
          <AutomationDashboard />

          <EmailEnrichmentPanel />

          {config?.hasGoogleApiKey && (
            <div className="mt-6">
              <GooglePlacesImport currentCity={currentCity} />
            </div>
          )}

          <QuickAdd currentCity={currentCity} />

          <CSVImport />

          <LeadForm 
            onSubmit={(data) => createLeadMutation.mutate(data)}
            isSubmitting={createLeadMutation.isPending}
            currentCity={currentCity}
          />

          <div className="mt-8">
            <div className="flex flex-col gap-4 mb-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <h2 className="text-lg font-semibold text-foreground">
                  Saved Leads
                  {filteredLeads.length > 0 && (
                    <span className="ml-2 text-sm font-normal text-muted-foreground">
                      ({filteredLeads.length})
                    </span>
                  )}
                </h2>
                <div className="flex items-center gap-2 flex-wrap">
                  {config?.syncConfigured && (
                    <Button
                      data-testid="button-sync-all"
                      variant="outline"
                      onClick={() => syncAllMutation.mutate()}
                      disabled={leads.length === 0 || syncAllMutation.isPending}
                      className="gap-2 btn-press"
                    >
                      {syncAllMutation.isPending ? (
                        <Spinner className="w-4 h-4" />
                      ) : (
                        <CloudUpload className="w-4 h-4" />
                      )}
                      Sync to DentalLeadGenius
                    </Button>
                  )}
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

              <div className="flex flex-wrap gap-2">
                <Button
                  data-testid="button-filter-all"
                  variant={statusFilter === "all" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setStatusFilter("all")}
                  className="min-h-10 px-4"
                >
                  All
                  <span className="ml-1.5 text-xs opacity-70">({leads.length})</span>
                </Button>
                {leadStatuses.map((status) => {
                  const count = leads.filter(l => l.status === status).length;
                  return (
                    <Button
                      key={status}
                      data-testid={`button-filter-${status}`}
                      variant={statusFilter === status ? "default" : "outline"}
                      size="sm"
                      onClick={() => setStatusFilter(status)}
                      className="min-h-10 px-4"
                    >
                      {statusLabels[status]}
                      <span className="ml-1.5 text-xs opacity-70">({count})</span>
                    </Button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    data-testid="input-search-leads"
                    placeholder="Search clinics..."
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    className="pl-10 min-h-11"
                  />
                </div>
                <div className="relative flex-1 sm:max-w-[200px]">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    data-testid="input-filter-city"
                    placeholder="Filter by city..."
                    value={cityFilter}
                    onChange={(e) => setCityFilter(e.target.value)}
                    className="pl-10 min-h-11"
                  />
                </div>
              </div>
            </div>

            {leadsLoading ? (
              <LoadingOverlay message="Loading leads..." />
            ) : (
              <div className="fade-in">
                <LeadsTable 
                  leads={filteredLeads}
                  onEdit={handleEditLead}
                  onDelete={handleDeleteLead}
                  onStatusChange={handleStatusChange}
                  isDeleting={deleteLeadMutation.isPending}
                />
              </div>
            )}
          </div>
        </main>
      </div>

      <EditLeadDialog
        lead={editingLead}
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        onSubmit={handleEditSubmit}
        isSubmitting={updateLeadMutation.isPending}
      />
    </div>
  );
}
