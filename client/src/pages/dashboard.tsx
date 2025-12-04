import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Spinner } from "@/components/ui/spinner";
import { 
  Users, 
  Mail, 
  CheckCircle2, 
  AlertTriangle,
  TrendingUp,
  Building2,
  Activity,
  BarChart3,
  Globe,
  Shield,
  Zap,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  Target,
  Calendar
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";

interface AnalyticsSummary {
  timestamp: string;
  leads: {
    total: number;
    withEmail: number;
    withPhone: number;
    withWebsite: number;
    verifiedEmails: number;
    duplicatesRemoved: number;
  };
  quality: {
    tierA: number;
    tierB: number;
    tierC: number;
    avgLeadScore: number;
    avgEmailConfidence: number;
  };
  sync: {
    synced: number;
    pending: number;
    failed: number;
    syncRate: number;
  };
  fraud: {
    highRisk: number;
    mediumRisk: number;
    lowRisk: number;
    trusted: number;
  };
  enrichment: {
    complete: number;
    inProgress: number;
    pending: number;
    avgEnrichmentTime: number;
  };
  cities: {
    name: string;
    leadCount: number;
    verifiedEmails: number;
    avgScore: number;
  }[];
}

interface FunnelStage {
  stage: string;
  count: number;
  percentage: number;
  dropoff: number;
}

function StatCard({ 
  title, 
  value, 
  icon: Icon, 
  description, 
  trend,
  trendUp,
  variant = "default"
}: { 
  title: string;
  value: string | number;
  icon: any;
  description?: string;
  trend?: string;
  trendUp?: boolean;
  variant?: "default" | "success" | "warning" | "danger";
}) {
  const variantStyles = {
    default: "bg-blue-500/10 text-blue-600",
    success: "bg-green-500/10 text-green-600",
    warning: "bg-amber-500/10 text-amber-600",
    danger: "bg-red-500/10 text-red-600",
  };
  
  return (
    <Card className="hover-elevate">
      <CardContent className="pt-6">
        <div className="flex items-start justify-between">
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-3xl font-bold" data-testid={`stat-${title.toLowerCase().replace(/\s+/g, '-')}`}>
              {value}
            </p>
            {description && (
              <p className="text-xs text-muted-foreground">{description}</p>
            )}
            {trend && (
              <div className={`flex items-center gap-1 text-xs ${trendUp ? 'text-green-600' : 'text-red-600'}`}>
                {trendUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {trend}
              </div>
            )}
          </div>
          <div className={`p-3 rounded-lg ${variantStyles[variant]}`}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function TierBadge({ tier, count }: { tier: "A" | "B" | "C"; count: number }) {
  const styles = {
    A: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    B: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    C: "bg-gray-500/10 text-gray-600 border-gray-500/20",
  };
  
  return (
    <div className={`flex items-center justify-between p-4 rounded-lg border ${styles[tier]}`}>
      <div className="flex items-center gap-3">
        <div className={`text-2xl font-bold ${tier === "A" ? "text-emerald-600" : tier === "B" ? "text-amber-600" : "text-gray-600"}`}>
          {tier}
        </div>
        <div>
          <p className="font-medium">{tier === "A" ? "High Intent" : tier === "B" ? "Medium Intent" : "Low Intent"}</p>
          <p className="text-xs text-muted-foreground">
            {tier === "A" ? "Ready to convert" : tier === "B" ? "Needs nurturing" : "Requires qualification"}
          </p>
        </div>
      </div>
      <div className="text-2xl font-bold" data-testid={`tier-${tier.toLowerCase()}-count`}>{count}</div>
    </div>
  );
}

function FunnelStep({ stage, index, total }: { stage: FunnelStage; index: number; total: number }) {
  const width = 100 - (index * 15);
  
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span>{stage.stage}</span>
        <span className="font-medium">{stage.count}</span>
      </div>
      <div className="relative">
        <div 
          className="h-8 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-md flex items-center justify-end pr-3"
          style={{ width: `${width}%` }}
        >
          <span className="text-xs font-medium text-white">{stage.percentage}%</span>
        </div>
        {index > 0 && stage.dropoff > 0 && (
          <span className="absolute right-0 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
            -{stage.dropoff}%
          </span>
        )}
      </div>
    </div>
  );
}

function CityRow({ city, index }: { city: { name: string; leadCount: number; verifiedEmails: number; avgScore: number }; index: number }) {
  return (
    <div className="flex items-center justify-between py-3 border-b last:border-0">
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground w-6">{index + 1}.</span>
        <div>
          <p className="font-medium">{city.name}</p>
          <p className="text-xs text-muted-foreground">{city.verifiedEmails} verified emails</p>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <Badge variant="outline">{city.leadCount} leads</Badge>
        <div className="text-right">
          <p className="text-sm font-medium">{city.avgScore}</p>
          <p className="text-xs text-muted-foreground">avg score</p>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data: summary, isLoading: summaryLoading, refetch } = useQuery<AnalyticsSummary>({
    queryKey: ["/api/analytics/summary"],
    refetchInterval: 30000,
  });

  const { data: funnelData, isLoading: funnelLoading } = useQuery<{ stages: FunnelStage[] }>({
    queryKey: ["/api/analytics/funnel"],
  });

  if (summaryLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4">
          <Spinner className="w-8 h-8 mx-auto" />
          <p className="text-muted-foreground">Loading analytics dashboard...</p>
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="pt-6 text-center space-y-4">
            <AlertTriangle className="w-12 h-12 mx-auto text-amber-500" />
            <p>Failed to load analytics data</p>
            <Button onClick={() => refetch()} data-testid="button-retry">
              <RefreshCw className="w-4 h-4 mr-2" />
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">Analytics Dashboard</h1>
              <p className="text-muted-foreground text-sm">
                Real-time lead intelligence for DentalMapsHelper
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link href="/">
                <Button variant="outline" size="sm" data-testid="button-back-home">
                  <Building2 className="w-4 h-4 mr-2" />
                  Lead Manager
                </Button>
              </Link>
              <Button onClick={() => refetch()} variant="outline" size="sm" data-testid="button-refresh">
                <RefreshCw className="w-4 h-4 mr-2" />
                Refresh
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Leads"
            value={summary.leads.total.toLocaleString()}
            icon={Users}
            description={`${summary.leads.withEmail} with email`}
            variant="default"
          />
          <StatCard
            title="Verified Emails"
            value={summary.leads.verifiedEmails.toLocaleString()}
            icon={Mail}
            description={`${summary.quality.avgEmailConfidence}% avg confidence`}
            variant="success"
          />
          <StatCard
            title="Avg Lead Score"
            value={summary.quality.avgLeadScore}
            icon={TrendingUp}
            description="AI-powered scoring"
            variant="default"
          />
          <StatCard
            title="Sync Rate"
            value={`${summary.sync.syncRate}%`}
            icon={Zap}
            description={`${summary.sync.synced} synced to DLG`}
            variant={summary.sync.syncRate >= 90 ? "success" : summary.sync.syncRate >= 70 ? "warning" : "danger"}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="w-5 h-5" />
                    Lead Quality Distribution
                  </CardTitle>
                  <CardDescription>AI-powered tier classification</CardDescription>
                </div>
                <Badge variant="outline" className="text-xs">
                  Updated {new Date(summary.timestamp).toLocaleTimeString()}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <TierBadge tier="A" count={summary.quality.tierA} />
              <TierBadge tier="B" count={summary.quality.tierB} />
              <TierBadge tier="C" count={summary.quality.tierC} />
              
              <div className="pt-4 border-t">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-2xl font-bold text-emerald-600">{summary.fraud.trusted}</p>
                    <p className="text-xs text-muted-foreground">Trusted</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-amber-600">{summary.fraud.mediumRisk}</p>
                    <p className="text-xs text-muted-foreground">Needs Review</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-red-600">{summary.fraud.highRisk}</p>
                    <p className="text-xs text-muted-foreground">Suspicious</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="w-5 h-5" />
                Fraud Detection
              </CardTitle>
              <CardDescription>AI-powered risk assessment</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    Trusted
                  </span>
                  <span className="font-medium">{summary.fraud.trusted}</span>
                </div>
                <Progress 
                  value={(summary.fraud.trusted / summary.leads.total) * 100} 
                  className="h-2"
                />
              </div>
              
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    Low Risk
                  </span>
                  <span className="font-medium">{summary.fraud.lowRisk}</span>
                </div>
                <Progress 
                  value={(summary.fraud.lowRisk / summary.leads.total) * 100} 
                  className="h-2"
                />
              </div>
              
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-orange-500" />
                    Medium Risk
                  </span>
                  <span className="font-medium">{summary.fraud.mediumRisk}</span>
                </div>
                <Progress 
                  value={(summary.fraud.mediumRisk / summary.leads.total) * 100} 
                  className="h-2"
                />
              </div>
              
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-500" />
                    High Risk
                  </span>
                  <span className="font-medium">{summary.fraud.highRisk}</span>
                </div>
                <Progress 
                  value={(summary.fraud.highRisk / summary.leads.total) * 100} 
                  className="h-2"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="w-5 h-5" />
                Conversion Funnel
              </CardTitle>
              <CardDescription>Lead progression through pipeline</CardDescription>
            </CardHeader>
            <CardContent>
              {funnelLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Spinner className="w-6 h-6" />
                </div>
              ) : funnelData?.stages ? (
                <div className="space-y-4">
                  {funnelData.stages.map((stage, index) => (
                    <FunnelStep 
                      key={stage.stage} 
                      stage={stage} 
                      index={index}
                      total={funnelData.stages.length}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No funnel data available</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="w-5 h-5" />
                Top Cities
              </CardTitle>
              <CardDescription>Leads by geographic location</CardDescription>
            </CardHeader>
            <CardContent>
              {summary.cities.length > 0 ? (
                <div>
                  {summary.cities.slice(0, 5).map((city, index) => (
                    <CityRow key={city.name} city={city} index={index} />
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No city data available</p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5" />
              Enrichment Pipeline Status
            </CardTitle>
            <CardDescription>AI enrichment progress and performance</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-lg bg-green-500/10 text-center">
                <p className="text-2xl font-bold text-green-600">{summary.enrichment.complete}</p>
                <p className="text-sm text-muted-foreground">Complete</p>
              </div>
              <div className="p-4 rounded-lg bg-blue-500/10 text-center">
                <p className="text-2xl font-bold text-blue-600">{summary.enrichment.inProgress}</p>
                <p className="text-sm text-muted-foreground">In Progress</p>
              </div>
              <div className="p-4 rounded-lg bg-amber-500/10 text-center">
                <p className="text-2xl font-bold text-amber-600">{summary.enrichment.pending}</p>
                <p className="text-sm text-muted-foreground">Pending</p>
              </div>
              <div className="p-4 rounded-lg bg-purple-500/10 text-center">
                <p className="text-2xl font-bold text-purple-600">
                  {summary.enrichment.avgEnrichmentTime > 0 
                    ? `${(summary.enrichment.avgEnrichmentTime / 1000).toFixed(1)}s`
                    : "N/A"
                  }
                </p>
                <p className="text-sm text-muted-foreground">Avg Time</p>
              </div>
            </div>
            
            <div className="mt-6 pt-4 border-t">
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-muted-foreground">Enrichment Progress</span>
                <span className="font-medium">
                  {summary.leads.total > 0 
                    ? Math.round((summary.enrichment.complete / summary.leads.total) * 100)
                    : 0
                  }%
                </span>
              </div>
              <Progress 
                value={summary.leads.total > 0 
                  ? (summary.enrichment.complete / summary.leads.total) * 100
                  : 0
                } 
                className="h-3"
              />
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="hover-elevate">
            <CardContent className="pt-6 text-center">
              <p className="text-3xl font-bold text-blue-600">{summary.leads.withWebsite}</p>
              <p className="text-sm text-muted-foreground">With Website</p>
            </CardContent>
          </Card>
          <Card className="hover-elevate">
            <CardContent className="pt-6 text-center">
              <p className="text-3xl font-bold text-green-600">{summary.leads.withPhone}</p>
              <p className="text-sm text-muted-foreground">With Phone</p>
            </CardContent>
          </Card>
          <Card className="hover-elevate">
            <CardContent className="pt-6 text-center">
              <p className="text-3xl font-bold text-purple-600">{summary.sync.pending}</p>
              <p className="text-sm text-muted-foreground">Pending Sync</p>
            </CardContent>
          </Card>
          <Card className="hover-elevate">
            <CardContent className="pt-6 text-center">
              <p className="text-3xl font-bold text-red-600">{summary.leads.duplicatesRemoved}</p>
              <p className="text-sm text-muted-foreground">Duplicates Found</p>
            </CardContent>
          </Card>
        </div>

        <div className="text-center text-xs text-muted-foreground py-4">
          <p>Last updated: {new Date(summary.timestamp).toLocaleString()}</p>
          <p className="mt-1">DentalMapsHelper Analytics Dashboard v2.0</p>
        </div>
      </div>
    </div>
  );
}
