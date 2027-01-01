import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Database,
  Eye,
  Megaphone,
  Plus,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import EmptyState from '../components/EmptyState';
import GlassCard from '../components/GlassCard';
import LoadingState from '../components/LoadingState';
import StatCard from '../components/StatCard';
import { formatCurrency, formatNumber, getStatusBadgeClass } from '../utils/format';

const PIE_COLORS = ['#B99AFF', '#8B5CF6', '#6EE7B7', '#FCD34D', '#7C3AED', '#A78BFA'];

function ChartTooltip({ active, payload, label, currency = false }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-lavender/25 bg-surface/95 px-3.5 py-2.5 text-xs shadow-glow backdrop-blur-md">
      {label ? <p className="mb-1.5 font-medium text-white">{label}</p> : null}
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-ink-secondary">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || entry.payload?.fill || '#B99AFF' }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-medium text-white">
              {currency
                ? formatCurrency(entry.value)
                : typeof entry.value === 'number' && entry.unit === '%'
                  ? `${entry.value}%`
                  : formatNumber(entry.value, entry.value >= 10000)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const INSIGHT_STYLE = {
  trend: {
    label: 'Trending Category',
    icon: TrendingUp,
    badge: 'border-lavender/25 bg-lavender/10 text-lavender',
  },
  creator: {
    label: 'High-Potential Creator',
    icon: Sparkles,
    badge: 'border-status-success/25 bg-status-success/10 text-status-success',
  },
  risk: {
    label: 'Campaign Risk',
    icon: AlertTriangle,
    badge: 'border-status-warning/25 bg-status-warning/10 text-status-warning',
  },
  optimization: {
    label: 'Budget Suggestion',
    icon: SlidersHorizontal,
    badge: 'border-violet-accent/35 bg-violet-accent/15 text-lavender',
  },
};

export default function OverviewPage({
  overview,
  loading,
  error,
  onNewCampaign,
}) {
  const navigate = useNavigate();

  if (loading && !overview) {
    return <LoadingState label="Loading dashboard analytics from FastAPI…" />;
  }

  if (error && !overview) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Unable to load dashboard data"
        description={error}
      />
    );
  }

  const {
    kpis,
    budget_distribution: budgetData = [],
    predicted_vs_actual: viewsData = [],
    performance_trends: trendData = [],
    influencer_engagement: engagementData = [],
    insights = [],
    recent_campaigns: recentCampaigns = [],
    is_demo_data: isDemoData,
  } = overview || {};

  const quickActions = [
    {
      label: 'Create Campaign',
      desc: 'Launch & estimate reach',
      icon: Plus,
      onClick: onNewCampaign,
      primary: true,
    },
    {
      label: 'Analyse Influencers',
      desc: 'Score ROI & risk fit',
      icon: Users,
      onClick: () => navigate('/influencers'),
    },
    {
      label: 'Optimize Budget',
      desc: 'Run weighted allocation',
      icon: SlidersHorizontal,
      onClick: () => navigate('/budget-optimizer'),
    },
    {
      label: 'Ask AI',
      desc: 'Query workspace insights',
      icon: Bot,
      onClick: () => navigate('/ai-agents'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Marketing <span className="gradient-text">Overview</span>
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Real-time campaign budgets, creator performance, predicted reach, and AI recommendations.
          </p>
        </div>
        {isDemoData ? (
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-status-warning/25 bg-status-warning/10 px-3 py-1 text-xs font-medium text-status-warning">
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Seeded Demo Data · SQLite</span>
          </div>
        ) : null}
      </div>

      {/* KPI Cards */}
      <section aria-label="Key performance indicators" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Campaign Budget"
          value={formatCurrency(kpis?.total_campaign_budget ?? 0)}
          subtitle={`Avg. ${kpis?.avg_roi_estimate ?? 0}x projected ROI`}
          icon={Wallet}
          accent="lavender"
        />
        <StatCard
          title="Active Campaigns"
          value={formatNumber(kpis?.active_campaigns ?? 0)}
          subtitle={`${kpis?.total_campaigns ?? 0} total in workspace`}
          icon={Megaphone}
          accent="success"
        />
        <StatCard
          title="Influencers Analysed"
          value={formatNumber(kpis?.influencers_analysed ?? 0)}
          subtitle="Verified engagement & risk"
          icon={Users}
          accent="lavender"
        />
        <StatCard
          title="Predicted Campaign Reach"
          value={formatNumber(kpis?.predicted_campaign_reach ?? 0, true)}
          subtitle="Combined across active plans"
          icon={Eye}
          accent="success"
        />
      </section>

      {/* Quick Actions */}
      <section aria-label="Quick actions" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className={`group flex items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                action.primary
                  ? 'border-lavender/35 bg-gradient-to-br from-violet-accent/30 to-lavender/10 hover:border-lavender/60 hover:shadow-glow-sm'
                  : 'glass-card glass-card-interactive'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  action.primary
                    ? 'bg-gradient-to-br from-violet-accent to-lavender text-obsidian'
                    : 'border border-lavender/20 bg-violet-accent/15 text-lavender'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{action.label}</p>
                <p className="truncate text-xs text-ink-secondary">{action.desc}</p>
              </div>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-ink-secondary transition group-hover:translate-x-0.5 group-hover:text-lavender"
                aria-hidden="true"
              />
            </button>
          );
        })}
      </section>

      {/* Performance Charts — 2x2 Grid */}
      <section aria-label="Performance charts" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Campaign Budget Distribution */}
        <GlassCard className="p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white">Campaign Budget Distribution</h2>
            <p className="text-xs text-ink-secondary">Allocated investment across top campaigns</p>
          </div>
          <div className="h-64 w-full">
            {budgetData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={budgetData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {budgetData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} stroke="rgba(9,9,15,0.8)" />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip currency />} />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: '11px', color: '#A8A2B8' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-ink-secondary">
                No campaign budget data yet.
              </div>
            )}
          </div>
        </GlassCard>

        {/* 2. Predicted vs Actual Views */}
        <GlassCard className="p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white">Predicted vs. Actual Views</h2>
            <p className="text-xs text-ink-secondary">Forecast accuracy across active and completed plans</p>
          </div>
          <div className="h-64 w-full">
            {viewsData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={viewsData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(185,154,255,0.08)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" stroke="#A8A2B8" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="#A8A2B8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatNumber(v, true)}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="predicted_views" name="Predicted" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="actual_views" name="Actual" fill="#6EE7B7" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-ink-secondary">
                No view forecast data yet.
              </div>
            )}
          </div>
        </GlassCard>

        {/* 3. Campaign Performance Trends */}
        <GlassCard className="p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white">Campaign Performance Trends</h2>
            <p className="text-xs text-ink-secondary">Monthly predicted vs. delivered view momentum</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="actualTrend" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#B99AFF" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="predTrend" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6EE7B7" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#6EE7B7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(185,154,255,0.08)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="period" stroke="#A8A2B8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#A8A2B8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => formatNumber(v, true)}
                />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="actual_views"
                  name="Actual Views"
                  stroke="#B99AFF"
                  strokeWidth={2}
                  fill="url(#actualTrend)"
                />
                <Area
                  type="monotone"
                  dataKey="predicted_views"
                  name="Predicted Views"
                  stroke="#6EE7B7"
                  strokeWidth={2}
                  fill="url(#predTrend)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* 4. Influencer Engagement Comparison */}
        <GlassCard className="p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white">Influencer Engagement Comparison</h2>
            <p className="text-xs text-ink-secondary">Engagement rate (%) across shortlisted creators</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={engagementData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 16, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(185,154,255,0.08)" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" stroke="#A8A2B8" fontSize={11} tickLine={false} axisLine={false} unit="%" />
                <YAxis
                  dataKey="name"
                  type="category"
                  stroke="#A8A2B8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={95}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar
                  dataKey="engagement_rate"
                  name="Engagement Rate"
                  unit="%"
                  fill="#B99AFF"
                  radius={[0, 6, 6, 0]}
                  barSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </section>

      {/* AI Insights Panel */}
      <section aria-label="AI insights">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">AI Insights Panel</h2>
            <p className="text-xs text-ink-secondary">
              Trending categories, high-potential creators, risk alerts, and budget recommendations
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/ai-agents')}
            className="ghost-button inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <Bot className="h-3.5 w-3.5 text-lavender" aria-hidden="true" />
            <span>Open AI Agents</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {insights.map((insight) => {
            const style = INSIGHT_STYLE[insight.kind] || INSIGHT_STYLE.trend;
            const Icon = style.icon;
            return (
              <GlassCard key={insight.id} interactive className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${style.badge}`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {style.label}
                    </span>
                    {insight.metric_label ? (
                      <span className="font-mono text-xs font-medium text-white">
                        {insight.metric_label}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-white">{insight.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                    {insight.description}
                  </p>
                </div>
                {insight.action_route ? (
                  <button
                    type="button"
                    onClick={() => navigate(insight.action_route)}
                    className="mt-4 inline-flex w-fit items-center gap-1.5 text-xs font-medium text-lavender transition hover:text-white"
                  >
                    <span>Explore action</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </GlassCard>
            );
          })}
        </div>
      </section>

      {/* Recent Campaigns Table */}
      <GlassCard className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lavender/10 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base font-semibold text-white">Recent Campaigns</h2>
            <p className="text-xs text-ink-secondary">Latest creator investments and reach forecasts</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/campaigns')}
            className="text-xs font-medium text-lavender transition hover:text-white"
          >
            View all campaigns →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-lavender/10 text-[11px] uppercase tracking-wider text-ink-secondary">
                <th scope="col" className="px-6 py-3 font-medium">Campaign</th>
                <th scope="col" className="px-6 py-3 font-medium">Budget</th>
                <th scope="col" className="px-6 py-3 font-medium">Status</th>
                <th scope="col" className="px-6 py-3 font-medium">Target Audience</th>
                <th scope="col" className="px-6 py-3 text-right font-medium">Predicted Reach</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lavender/10">
              {recentCampaigns.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => navigate(`/campaigns/${c.id}`)}
                  className="cursor-pointer transition hover:bg-lavender/5"
                >
                  <td className="px-6 py-4">
                    <p className="font-medium text-white">{c.name}</p>
                    <p className="text-xs text-ink-secondary">{c.category}</p>
                  </td>
                  <td className="px-6 py-4 font-mono text-xs text-white">
                    {formatCurrency(c.budget)}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${getStatusBadgeClass(
                        c.status
                      )}`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-ink-secondary">{c.target_audience}</td>
                  <td className="px-6 py-4 text-right font-mono text-xs text-lavender">
                    {formatNumber(c.predicted_reach, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
}
