import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { 
  Mail, 
  Globe, 
  Play, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  Zap,
  Clock,
  ShieldCheck,
  Star,
  Copy,
  Brain
} from "lucide-react";

interface AIStats {
  verifiedEmails: number;
  highQualityLeads: number;
  mediumQualityLeads: number;
  lowQualityLeads: number;
  duplicateCount: number;
  averageScore: number;
  tierA?: number;
  tierB?: number;
  tierC?: number;
  fraudRisk?: number;
}

interface ExtractorStatus {
  timestamp: string;
  totalLeads: number;
  leadsWithoutEmail: number;
  leadsWithEmail: number;
  leadsWithWebsite: number;
  leadsEligibleForExtraction: number;
  lastRunAt: string | null;
  lastRunProcessed: number;
  lastRunEmailsFound: number;
  isRunning: boolean;
  schedulerActive: boolean;
  nextScheduledRun: string | null;
  aiStats?: AIStats;
}

interface ExtractionResult {
  timestamp: string;
  success: boolean;
  processed: number;
  emailsFound: number;
  syncedToGenius: number;
  skipped: number;
  errors: number;
}

export function EmailEnrichmentPanel() {
  const { toast } = useToast();
  const [showDetails, setShowDetails] = useState(false);

  const { data: status, isLoading: statusLoading, refetch: refetchStatus } = useQuery<ExtractorStatus>({
    queryKey: ["/api/email-extractor/status"],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  const runExtractionMutation = useMutation({
    mutationFn: async (limit: number = 20) => {
      const res = await apiRequest("POST", "/api/email-extractor/run", { limit });
      return res.json() as Promise<ExtractionResult>;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/email-extractor/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "Email Extraction Complete",
        description: `Found ${data.emailsFound} emails from ${data.processed} websites. ${data.syncedToGenius} synced to DentalLeadGenius.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Extraction Failed",
        description: error.message || "Failed to run email extraction",
        variant: "destructive",
      });
    },
  });

  const clearFailedMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/email-extractor/clear-failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/email-extractor/status"] });
      toast({
        title: "Cache Cleared",
        description: "Failed websites will be retried on next extraction",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to clear cache",
        variant: "destructive",
      });
    },
  });

  if (statusLoading) {
    return (
      <Card className="mt-6">
        <CardContent className="py-8">
          <div className="flex items-center justify-center gap-2">
            <Spinner className="w-5 h-5" />
            <span className="text-muted-foreground">Loading email enrichment status...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const emailProgress = status?.totalLeads 
    ? Math.round((status.leadsWithEmail / status.totalLeads) * 100) 
    : 0;

  const formatTime = (isoString: string | null) => {
    if (!isoString) return "Never";
    const date = new Date(isoString);
    return date.toLocaleString();
  };

  const getTimeUntil = (isoString: string | null) => {
    if (!isoString) return null;
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = date.getTime() - now.getTime();
    if (diffMs < 0) return "soon";
    const minutes = Math.round(diffMs / 60000);
    return `${minutes}m`;
  };

  return (
    <Card className="mt-6">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-blue-500/10">
              <Mail className="w-5 h-5 text-blue-500" />
            </div>
            <div>
              <CardTitle className="text-base">Email Enrichment</CardTitle>
              <CardDescription className="text-xs">
                Extract contact emails from clinic websites
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {status?.schedulerActive ? (
              <Badge variant="outline" className="text-green-600 border-green-600/30 bg-green-500/10">
                <Zap className="w-3 h-3 mr-1" />
                Auto-running
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                Manual mode
              </Badge>
            )}
            {status?.isRunning && (
              <Badge className="bg-blue-500 text-white">
                <Spinner className="w-3 h-3 mr-1" />
                Extracting...
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Progress Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Leads with email</span>
            <span className="font-medium">
              {status?.leadsWithEmail || 0} / {status?.totalLeads || 0} ({emailProgress}%)
            </span>
          </div>
          <Progress value={emailProgress} className="h-2" />
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-muted/50">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
              <Globe className="w-3 h-3" />
              With Website
            </div>
            <div className="font-semibold" data-testid="text-leads-with-website">
              {status?.leadsWithWebsite || 0}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-muted/50">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
              <Mail className="w-3 h-3" />
              With Email
            </div>
            <div className="font-semibold text-green-600" data-testid="text-leads-with-email">
              {status?.leadsWithEmail || 0}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-muted/50">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
              <AlertCircle className="w-3 h-3" />
              Missing Email
            </div>
            <div className="font-semibold text-amber-600" data-testid="text-leads-without-email">
              {status?.leadsWithoutEmail || 0}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-muted/50">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
              <CheckCircle2 className="w-3 h-3" />
              Ready to Extract
            </div>
            <div className="font-semibold text-blue-600" data-testid="text-leads-eligible">
              {status?.leadsEligibleForExtraction || 0}
            </div>
          </div>
        </div>

        {/* AI Enhancement Stats */}
        {status?.aiStats && (
          <div className="p-4 rounded-lg bg-gradient-to-r from-purple-500/5 via-blue-500/5 to-cyan-500/5 border border-purple-500/10">
            <div className="flex items-center gap-2 mb-3">
              <Brain className="w-4 h-4 text-purple-500" />
              <span className="font-medium text-sm">AI Enhancement Stats</span>
              {status.aiStats.averageScore > 0 && (
                <Badge variant="outline" className="text-purple-600 border-purple-600/30 bg-purple-500/10 ml-auto">
                  Avg Score: {Math.round(status.aiStats.averageScore)}
                </Badge>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-2 rounded-md bg-white/50 dark:bg-white/5">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs mb-1">
                  <ShieldCheck className="w-3 h-3 text-green-500" />
                  Verified
                </div>
                <div className="font-semibold text-green-600" data-testid="text-verified-emails">
                  {status.aiStats.verifiedEmails}
                </div>
              </div>
              <div className="p-2 rounded-md bg-white/50 dark:bg-white/5">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs mb-1">
                  <Star className="w-3 h-3 text-emerald-500" />
                  High Quality
                </div>
                <div className="font-semibold text-emerald-600" data-testid="text-high-quality">
                  {status.aiStats.highQualityLeads}
                </div>
              </div>
              <div className="p-2 rounded-md bg-white/50 dark:bg-white/5">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs mb-1">
                  <Star className="w-3 h-3 text-amber-500" />
                  Medium Quality
                </div>
                <div className="font-semibold text-amber-600" data-testid="text-medium-quality">
                  {status.aiStats.mediumQualityLeads}
                </div>
              </div>
              <div className="p-2 rounded-md bg-white/50 dark:bg-white/5">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs mb-1">
                  <Star className="w-3 h-3 text-gray-400" />
                  Low Quality
                </div>
                <div className="font-semibold text-muted-foreground" data-testid="text-low-quality">
                  {status.aiStats.lowQualityLeads}
                </div>
              </div>
              <div className="p-2 rounded-md bg-white/50 dark:bg-white/5">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs mb-1">
                  <Copy className="w-3 h-3 text-orange-500" />
                  Duplicates
                </div>
                <div className="font-semibold text-orange-600" data-testid="text-duplicates">
                  {status.aiStats.duplicateCount}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Last Run Info */}
        {status?.lastRunAt && (
          <div className="p-3 rounded-lg bg-muted/30 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <Clock className="w-3.5 h-3.5" />
              Last extraction: {formatTime(status.lastRunAt)}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Processed: <span className="font-medium text-foreground">{status.lastRunProcessed}</span></span>
              <span>Emails found: <span className="font-medium text-green-600">{status.lastRunEmailsFound}</span></span>
              {status.nextScheduledRun && (
                <span>Next run: <span className="font-medium text-blue-600">{getTimeUntil(status.nextScheduledRun)}</span></span>
              )}
            </div>
          </div>
        )}

        {/* Info Text */}
        <p className="text-xs text-muted-foreground">
          DentalMapsHelper automatically extracts clinic email addresses from their websites 
          and syncs enriched leads to DentalLeadGenius for email campaigns.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Button
            data-testid="button-run-extraction"
            onClick={() => runExtractionMutation.mutate(20)}
            disabled={runExtractionMutation.isPending || status?.isRunning || (status?.leadsEligibleForExtraction || 0) === 0}
            className="gap-2"
          >
            {runExtractionMutation.isPending || status?.isRunning ? (
              <>
                <Spinner className="w-4 h-4" />
                Extracting...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Run Email Extractor Now
              </>
            )}
          </Button>
          
          <Button
            data-testid="button-refresh-status"
            variant="outline"
            size="icon"
            onClick={() => refetchStatus()}
            disabled={statusLoading}
          >
            <RefreshCw className="w-4 h-4" />
          </Button>

          <Button
            data-testid="button-clear-failed"
            variant="ghost"
            size="sm"
            onClick={() => clearFailedMutation.mutate()}
            disabled={clearFailedMutation.isPending}
            className="text-xs text-muted-foreground"
          >
            {clearFailedMutation.isPending ? (
              <Spinner className="w-3 h-3 mr-1" />
            ) : (
              <RefreshCw className="w-3 h-3 mr-1" />
            )}
            Retry Failed Sites
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
