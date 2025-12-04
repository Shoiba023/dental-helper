import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { 
  Building2, 
  Users, 
  CreditCard, 
  TrendingUp, 
  Mail, 
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  BarChart3,
  Settings,
  RefreshCw,
} from "lucide-react";

interface GlobalMetrics {
  totalTenants: number;
  activeTenants: number;
  trialTenants: number;
  byPlan: Record<string, number>;
  totalUsers: number;
  totalLocations: number;
  recentSignups: number;
}

interface AnalyticsSummary {
  leads: { total: number; verifiedEmails: number; };
  quality: { tierA: number; tierB: number; tierC: number; avgLeadScore: number; };
  sync: { synced: number; pending: number; failed: number; syncRate: number; };
  campaigns: { active: number; sent: number; openRate: number; clickRate: number; };
}

function MetricCard({ 
  title, 
  value, 
  description, 
  icon: Icon, 
  trend,
  className = "" 
}: { 
  title: string; 
  value: string | number; 
  description?: string; 
  icon: typeof Building2;
  trend?: { value: number; positive: boolean };
  className?: string;
}) {
  return (
    <Card className={`card-premium ${className}`}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 gap-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="flex items-baseline gap-2">
          <div className="text-2xl font-bold count-up" data-testid={`metric-${title.toLowerCase().replace(/\s+/g, '-')}`}>
            {value}
          </div>
          {trend && (
            <span className={`text-xs ${trend.positive ? "text-green-600" : "text-red-600"}`}>
              {trend.positive ? "+" : ""}{trend.value}%
            </span>
          )}
        </div>
        {description && (
          <p className="text-xs text-muted-foreground mt-1">{description}</p>
        )}
      </CardContent>
    </Card>
  );
}

function TenantOverview() {
  const { data: metrics, isLoading, refetch } = useQuery<GlobalMetrics>({
    queryKey: ["/api/admin/metrics"],
  });

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map(i => (
          <Card key={i} className="animate-pulse">
            <CardContent className="p-6">
              <div className="h-4 bg-muted rounded w-1/2 mb-2" />
              <div className="h-8 bg-muted rounded w-1/3" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const data = metrics || {
    totalTenants: 0,
    activeTenants: 0,
    trialTenants: 0,
    byPlan: {},
    totalUsers: 0,
    totalLocations: 0,
    recentSignups: 0,
  };

  return (
    <div className="space-y-6 animate-slide-up">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Tenant Overview</h2>
        <Button variant="outline" size="sm" onClick={() => refetch()} data-testid="button-refresh-metrics">
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Total Tenants"
          value={data.totalTenants}
          description="All organizations"
          icon={Building2}
        />
        <MetricCard
          title="Active Tenants"
          value={data.activeTenants}
          description="Paying customers"
          icon={CheckCircle}
        />
        <MetricCard
          title="Trial Tenants"
          value={data.trialTenants}
          description="In trial period"
          icon={Clock}
        />
        <MetricCard
          title="Recent Signups"
          value={data.recentSignups}
          description="Last 30 days"
          icon={TrendingUp}
          trend={{ value: 12, positive: true }}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tenants by Plan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {Object.entries(data.byPlan).map(([plan, count]) => (
              <div key={plan} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="capitalize">{plan}</Badge>
                </div>
                <span className="font-medium">{count}</span>
              </div>
            ))}
            {Object.keys(data.byPlan).length === 0 && (
              <p className="text-sm text-muted-foreground">No tenants yet</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Resource Usage</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Total Users</span>
                <span className="font-medium">{data.totalUsers}</span>
              </div>
              <Progress value={Math.min(100, (data.totalUsers / 100) * 100)} className="h-2" />
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Total Locations</span>
                <span className="font-medium">{data.totalLocations}</span>
              </div>
              <Progress value={Math.min(100, (data.totalLocations / 50) * 100)} className="h-2" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SystemHealth() {
  const { data: analytics } = useQuery<AnalyticsSummary>({
    queryKey: ["/api/analytics/summary"],
  });

  const { data: syncStatus } = useQuery({
    queryKey: ["/api/sync/status"],
  });

  return (
    <div className="space-y-6 animate-slide-up">
      <h2 className="text-lg font-semibold">System Health</h2>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Total Leads"
          value={analytics?.leads?.total || 0}
          description="In system"
          icon={Users}
        />
        <MetricCard
          title="Sync Rate"
          value={`${analytics?.sync?.syncRate || 0}%`}
          description="Successfully synced"
          icon={Activity}
        />
        <MetricCard
          title="High Quality Leads"
          value={analytics?.quality?.tierA || 0}
          description="A-tier leads"
          icon={TrendingUp}
        />
        <MetricCard
          title="Pending Sync"
          value={analytics?.sync?.pending || 0}
          description="Awaiting sync"
          icon={Clock}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Lead Quality Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Badge className="bg-green-500/10 text-green-600 border-green-200">Tier A</Badge>
                <Progress value={(analytics?.quality?.tierA || 0) / ((analytics?.leads?.total || 1) / 100)} className="flex-1 h-2" />
                <span className="text-sm font-medium w-12 text-right">{analytics?.quality?.tierA || 0}</span>
              </div>
              <div className="flex items-center gap-3">
                <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-200">Tier B</Badge>
                <Progress value={(analytics?.quality?.tierB || 0) / ((analytics?.leads?.total || 1) / 100)} className="flex-1 h-2" />
                <span className="text-sm font-medium w-12 text-right">{analytics?.quality?.tierB || 0}</span>
              </div>
              <div className="flex items-center gap-3">
                <Badge className="bg-gray-500/10 text-gray-600 border-gray-200">Tier C</Badge>
                <Progress value={(analytics?.quality?.tierC || 0) / ((analytics?.leads?.total || 1) / 100)} className="flex-1 h-2" />
                <span className="text-sm font-medium w-12 text-right">{analytics?.quality?.tierC || 0}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Service Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="status-dot status-dot-success" />
                <span className="text-sm">Lead Sync Service</span>
              </div>
              <Badge variant="outline" className="text-green-600">Healthy</Badge>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="status-dot status-dot-success" />
                <span className="text-sm">Email Enrichment</span>
              </div>
              <Badge variant="outline" className="text-green-600">Running</Badge>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="status-dot status-dot-success" />
                <span className="text-sm">Campaign Scheduler</span>
              </div>
              <Badge variant="outline" className="text-green-600">Active</Badge>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="status-dot status-dot-info" />
                <span className="text-sm">AI Receptionist</span>
              </div>
              <Badge variant="outline">Ready</Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function CampaignPerformance() {
  const { data: analytics } = useQuery<AnalyticsSummary>({
    queryKey: ["/api/analytics/summary"],
  });

  return (
    <div className="space-y-6 animate-slide-up">
      <h2 className="text-lg font-semibold">Campaign Performance</h2>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Active Campaigns"
          value={analytics?.campaigns?.active || 0}
          icon={Mail}
        />
        <MetricCard
          title="Emails Sent"
          value={analytics?.campaigns?.sent || 0}
          icon={Mail}
        />
        <MetricCard
          title="Open Rate"
          value={`${analytics?.campaigns?.openRate || 0}%`}
          icon={BarChart3}
        />
        <MetricCard
          title="Click Rate"
          value={`${analytics?.campaigns?.clickRate || 0}%`}
          icon={TrendingUp}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Campaign Templates</CardTitle>
          <CardDescription>Active nurture sequences</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
              <div>
                <p className="font-medium">5-Day Onboarding Nurture</p>
                <p className="text-sm text-muted-foreground">Welcome sequence for new leads</p>
              </div>
              <Badge>Active</Badge>
            </div>
            <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
              <div>
                <p className="font-medium">14-Day Reactivation</p>
                <p className="text-sm text-muted-foreground">Re-engage inactive leads</p>
              </div>
              <Badge variant="outline">Ready</Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function BillingOverview() {
  const { data: plans } = useQuery({
    queryKey: ["/api/billing/plans"],
  });

  return (
    <div className="space-y-6 animate-slide-up">
      <h2 className="text-lg font-semibold">Billing Overview</h2>
      
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="card-premium">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Monthly Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-primary">$0</div>
            <p className="text-sm text-muted-foreground mt-1">MRR from subscriptions</p>
          </CardContent>
        </Card>

        <Card className="card-premium">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Active Subscriptions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">0</div>
            <p className="text-sm text-muted-foreground mt-1">Paying customers</p>
          </CardContent>
        </Card>

        <Card className="card-premium">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Trial Conversions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">0%</div>
            <p className="text-sm text-muted-foreground mt-1">Trial to paid rate</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Available Plans</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {(plans as any)?.plans?.map((plan: any) => (
              <div key={plan.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                <div>
                  <p className="font-medium capitalize">{plan.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {plan.features?.slice(0, 2).join(" • ")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold">${plan.price}</p>
                  <p className="text-xs text-muted-foreground">/{plan.interval}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminPage() {
  return (
    <div className="container mx-auto py-8 px-4 max-w-7xl">
      <div className="mb-8 animate-fade-in">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-lg bg-gradient-primary flex items-center justify-center">
            <Settings className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Admin Panel</h1>
            <p className="text-muted-foreground">Global platform management</p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="tenants" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4 lg:w-auto lg:inline-flex">
          <TabsTrigger value="tenants" data-testid="tab-tenants">
            <Building2 className="w-4 h-4 mr-2 hidden sm:inline" />
            Tenants
          </TabsTrigger>
          <TabsTrigger value="health" data-testid="tab-health">
            <Activity className="w-4 h-4 mr-2 hidden sm:inline" />
            Health
          </TabsTrigger>
          <TabsTrigger value="campaigns" data-testid="tab-campaigns">
            <Mail className="w-4 h-4 mr-2 hidden sm:inline" />
            Campaigns
          </TabsTrigger>
          <TabsTrigger value="billing" data-testid="tab-billing">
            <CreditCard className="w-4 h-4 mr-2 hidden sm:inline" />
            Billing
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tenants">
          <TenantOverview />
        </TabsContent>

        <TabsContent value="health">
          <SystemHealth />
        </TabsContent>

        <TabsContent value="campaigns">
          <CampaignPerformance />
        </TabsContent>

        <TabsContent value="billing">
          <BillingOverview />
        </TabsContent>
      </Tabs>
    </div>
  );
}
