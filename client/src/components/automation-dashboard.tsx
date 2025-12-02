import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Spinner } from "@/components/ui/spinner";
import { 
  MapPin, 
  Plus, 
  Trash2, 
  Play, 
  Clock, 
  Zap,
  RefreshCw,
  Settings,
  AlertCircle,
  CheckCircle,
  Globe,
  CloudUpload,
  XCircle
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import type { MonitoredCity, AutomationSettings } from "@shared/schema";

interface SyncStats {
  timestamp: string;
  configured: boolean;
  clinicCacheSize: number;
  clinicCities: string[];
  clinicEndpoints: {
    available: boolean | null;
    error: string | null;
    lastChecked: string | null;
  };
  totalLeads: number;
  syncedLeads: number;
  pendingLeads: number;
  failedLeads: number;
}

function SyncStatusCard() {
  const { toast } = useToast();
  
  const { data: syncStats, isLoading: statsLoading, refetch: refetchStats } = useQuery<SyncStats>({
    queryKey: ["/api/sync/stats"],
    refetchInterval: 30000,
  });

  const testClinicsMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/sync/test-clinics");
      return res.json();
    },
    onSuccess: (data: any) => {
      refetchStats();
      toast({
        title: data.available ? "Clinic endpoints available" : "Clinic endpoints unavailable",
        description: data.message,
        variant: data.available ? "default" : "destructive",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Test failed",
        description: error.message || "Failed to test clinic endpoints",
        variant: "destructive",
      });
    },
  });

  if (!syncStats?.configured) {
    return (
      <Card className="card-fade-in border-dashed">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings className="w-4 h-4 text-muted-foreground" />
            DentalLeadGenius Integration
            <Badge variant="secondary" className="text-xs">Not Configured</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Configure DLG_IMPORT_URL and DLG_IMPORT_API_KEY to enable automatic lead synchronization.
          </p>
        </CardContent>
      </Card>
    );
  }

  const endpointsAvailable = syncStats.clinicEndpoints?.available === true;
  const endpointsUnavailable = syncStats.clinicEndpoints?.available === false;
  const endpointsNotTested = syncStats.clinicEndpoints?.available === null;

  return (
    <Card className="card-fade-in">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <CloudUpload className="w-4 h-4 text-primary" />
              DentalLeadGenius Sync Status
              {endpointsAvailable && (
                <Badge className="text-xs bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                  <CheckCircle className="w-3 h-3 mr-1" />
                  Clinic Mapping Active
                </Badge>
              )}
              {endpointsUnavailable && (
                <Badge variant="outline" className="text-xs border-amber-400 text-amber-700 dark:text-amber-300">
                  <AlertCircle className="w-3 h-3 mr-1" />
                  Clinic Mapping Pending
                </Badge>
              )}
            </CardTitle>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => testClinicsMutation.mutate()}
            disabled={testClinicsMutation.isPending}
            data-testid="button-test-clinics"
            className="btn-press"
          >
            {testClinicsMutation.isPending ? (
              <Spinner className="w-4 h-4 mr-2" />
            ) : (
              <RefreshCw className="w-4 h-4 mr-2" />
            )}
            Test Clinic Endpoints
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {statsLoading ? (
          <div className="flex items-center justify-center py-4">
            <Spinner className="w-6 h-6" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-muted/50 rounded-lg text-center">
                <div className="text-2xl font-bold text-foreground">{syncStats.totalLeads}</div>
                <div className="text-xs text-muted-foreground">Total Leads</div>
              </div>
              <div className="p-3 bg-green-50 dark:bg-green-950/30 rounded-lg text-center">
                <div className="text-2xl font-bold text-green-700 dark:text-green-400">{syncStats.syncedLeads}</div>
                <div className="text-xs text-muted-foreground">Synced</div>
              </div>
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg text-center">
                <div className="text-2xl font-bold text-amber-700 dark:text-amber-400">{syncStats.pendingLeads}</div>
                <div className="text-xs text-muted-foreground">Pending</div>
              </div>
              <div className="p-3 bg-red-50 dark:bg-red-950/30 rounded-lg text-center">
                <div className="text-2xl font-bold text-red-700 dark:text-red-400">{syncStats.failedLeads}</div>
                <div className="text-xs text-muted-foreground">Failed</div>
              </div>
            </div>

            {endpointsUnavailable && (
              <div className="flex items-start gap-3 p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-800">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium text-amber-800 dark:text-amber-200">Clinic Mapping Not Available</p>
                  <p className="text-amber-700 dark:text-amber-300 mt-1">
                    {syncStats.clinicEndpoints?.error || "Add /api/external/clinics endpoints to DentalLeadGenius to enable automatic clinic mapping."}
                  </p>
                  <p className="text-amber-600 dark:text-amber-400 mt-2 text-xs">
                    Leads will sync without clinic assignment until endpoints are added.
                  </p>
                </div>
              </div>
            )}

            {endpointsNotTested && (
              <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
                <Settings className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium">Clinic Endpoint Status Unknown</p>
                  <p className="text-muted-foreground mt-1">
                    Click "Test Clinic Endpoints" to check if clinic mapping is available on DentalLeadGenius.
                  </p>
                </div>
              </div>
            )}

            {endpointsAvailable && syncStats.clinicCacheSize > 0 && (
              <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-200 dark:border-green-800">
                <CheckCircle className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium text-green-800 dark:text-green-200">Clinic Mapping Active</p>
                  <p className="text-green-700 dark:text-green-300 mt-1">
                    {syncStats.clinicCacheSize} clinic(s) cached. New leads will be automatically mapped to clinics based on city/state.
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function AutomationDashboard() {
  const { toast } = useToast();
  const [newCityName, setNewCityName] = useState("");
  const [newCityCountry, setNewCityCountry] = useState("");

  const { data: cities = [], isLoading: citiesLoading } = useQuery<MonitoredCity[]>({
    queryKey: ["/api/automation/cities"],
  });

  const { data: settings, isLoading: settingsLoading } = useQuery<AutomationSettings>({
    queryKey: ["/api/automation/settings"],
  });

  const { data: config } = useQuery<{ hasGoogleApiKey: boolean }>({
    queryKey: ["/api/config"],
  });

  const addCityMutation = useMutation({
    mutationFn: async (cityData: { cityName: string; country?: string }) => {
      const res = await apiRequest("POST", "/api/automation/cities", cityData);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/automation/cities"] });
      setNewCityName("");
      setNewCityCountry("");
      toast({
        title: "City added",
        description: "City added to auto-collection list",
        variant: "default",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add city",
        variant: "destructive",
      });
    },
  });

  const removeCityMutation = useMutation({
    mutationFn: async (cityId: number) => {
      const res = await apiRequest("DELETE", `/api/automation/cities/${cityId}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/automation/cities"] });
      toast({
        title: "City removed",
        description: "City removed from auto-collection list",
        variant: "default",
      });
    },
  });

  const runCityMutation = useMutation({
    mutationFn: async (cityId: number) => {
      const res = await apiRequest("POST", `/api/automation/cities/${cityId}/run`);
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/automation/cities"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "Collection complete",
        description: data.message,
        variant: "default",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Collection failed",
        description: error.message || "Failed to collect leads",
        variant: "destructive",
      });
    },
  });

  const runAllMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/automation/run-all");
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/automation/cities"] });
      queryClient.invalidateQueries({ queryKey: ["/api/automation/settings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "All cities processed",
        description: data.message,
        variant: "default",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Collection failed",
        description: error.message || "Failed to run automation",
        variant: "destructive",
      });
    },
  });

  const cleanLeadsMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/leads/clean");
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "Cleanup complete",
        description: data.message,
        variant: "default",
      });
    },
  });

  const handleAddCity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCityName.trim()) return;
    addCityMutation.mutate({
      cityName: newCityName.trim(),
      country: newCityCountry.trim() || undefined,
    });
  };

  const hasApiKey = config?.hasGoogleApiKey;

  if (!hasApiKey) {
    return (
      <Card className="card-fade-in border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/20">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Zap className="w-5 h-5 text-amber-600" />
            Lead Collection Automation
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3 text-sm text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Google Maps API Key Required</p>
              <p className="text-amber-700 dark:text-amber-300 mt-1">
                To enable automated lead collection, please configure a Google Maps API key 
                in your environment settings (GOOGLE_MAPS_API_KEY).
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="card-fade-in">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Zap className="w-5 h-5 text-primary" />
                Lead Collection Automation
              </CardTitle>
              <CardDescription className="mt-1">
                Automatically collect dental clinic leads from cities you monitor
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => cleanLeadsMutation.mutate()}
                disabled={cleanLeadsMutation.isPending}
                data-testid="button-clean-leads"
                className="btn-press"
              >
                {cleanLeadsMutation.isPending ? (
                  <Spinner className="w-4 h-4 mr-2" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                Clean Invalid
              </Button>
              <Button
                size="sm"
                onClick={() => runAllMutation.mutate()}
                disabled={runAllMutation.isPending || cities.length === 0}
                data-testid="button-run-all"
                className="btn-press"
              >
                {runAllMutation.isPending ? (
                  <Spinner className="w-4 h-4 mr-2" />
                ) : (
                  <Play className="w-4 h-4 mr-2" />
                )}
                Run Now
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {settingsLoading ? (
            <div className="flex items-center justify-center py-4">
              <Spinner className="w-6 h-6" />
            </div>
          ) : settings && (
            <div className="flex flex-wrap gap-4 p-3 bg-muted/50 rounded-lg text-sm">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-muted-foreground" />
                <span className="text-muted-foreground">Refresh:</span>
                <span className="font-medium">Every 24 hours</span>
              </div>
              {settings.lastGlobalRunAt && (
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-green-600" />
                  <span className="text-muted-foreground">Last run:</span>
                  <span className="font-medium">
                    {formatDistanceToNow(new Date(settings.lastGlobalRunAt), { addSuffix: true })}
                  </span>
                </div>
              )}
              {settings.nextGlobalRunAt && (
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  <span className="text-muted-foreground">Next run:</span>
                  <span className="font-medium">
                    {format(new Date(settings.nextGlobalRunAt), "MMM d, h:mm a")}
                  </span>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleAddCity} className="flex flex-wrap gap-3">
            <div className="flex-1 min-w-[200px]">
              <Label htmlFor="cityName" className="sr-only">City Name</Label>
              <Input
                id="cityName"
                data-testid="input-city-name"
                placeholder="Enter city name (e.g., Calgary)"
                value={newCityName}
                onChange={(e) => setNewCityName(e.target.value)}
                className="min-h-11 input-smooth"
              />
            </div>
            <div className="w-32">
              <Label htmlFor="cityCountry" className="sr-only">Country</Label>
              <Input
                id="cityCountry"
                data-testid="input-city-country"
                placeholder="Country"
                value={newCityCountry}
                onChange={(e) => setNewCityCountry(e.target.value)}
                className="min-h-11 input-smooth"
              />
            </div>
            <Button 
              type="submit" 
              disabled={!newCityName.trim() || addCityMutation.isPending}
              data-testid="button-add-city"
              className="btn-press min-h-11"
            >
              {addCityMutation.isPending ? (
                <Spinner className="w-4 h-4 mr-2" />
              ) : (
                <Plus className="w-4 h-4 mr-2" />
              )}
              Add City
            </Button>
          </form>

          {citiesLoading ? (
            <div className="flex items-center justify-center py-8">
              <Spinner className="w-6 h-6" />
            </div>
          ) : cities.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <MapPin className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No cities added yet</p>
              <p className="text-sm mt-1">Add a city above to start auto-collecting leads</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-sm font-medium text-muted-foreground mb-2">
                Monitored Cities ({cities.length})
              </div>
              {cities.map((city) => (
                <div 
                  key={city.id}
                  className="flex items-center justify-between p-3 bg-muted/30 rounded-lg hover-elevate"
                  data-testid={`city-row-${city.id}`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10">
                      <Globe className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <div className="font-medium flex items-center gap-2">
                        {city.cityName}
                        {city.country && (
                          <span className="text-muted-foreground font-normal">
                            , {city.country}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                        <span className="flex items-center gap-1">
                          <CheckCircle className="w-3 h-3" />
                          {city.leadsFound || 0} leads found
                        </span>
                        {city.lastRunAt && (
                          <span>
                            Last: {formatDistanceToNow(new Date(city.lastRunAt), { addSuffix: true })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {city.isActive === "true" && (
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800">
                        Active
                      </Badge>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => runCityMutation.mutate(city.id)}
                      disabled={runCityMutation.isPending}
                      data-testid={`button-run-city-${city.id}`}
                      className="btn-press"
                    >
                      {runCityMutation.isPending ? (
                        <Spinner className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removeCityMutation.mutate(city.id)}
                      disabled={removeCityMutation.isPending}
                      data-testid={`button-remove-city-${city.id}`}
                      className="btn-press text-destructive hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <SyncStatusCard />
    </div>
  );
}
