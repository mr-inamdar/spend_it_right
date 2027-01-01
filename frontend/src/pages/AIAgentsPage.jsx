import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  Loader2,
  MessageSquare,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import AgentCard from '../components/AgentCard';
import GlassCard from '../components/GlassCard';
import {
  askAIAgent,
  listCampaigns,
  runAllAgents,
  runCampaignAuditor,
  runInfluencerIntel,
  runTrendScout,
} from '../services/dashboardService';
import { extractApiError, formatNumber } from '../utils/format';

const PROMPTS = [
  'Which creators have the highest predicted ROI?',
  'How should I optimize my total campaign budget?',
  'Which campaigns carry the highest risk right now?',
  'Give me a summary of my current workspace.',
];

function decisionBadge(action) {
  switch (action) {
    case 'proceed':
      return 'border-status-success/35 bg-status-success/10 text-status-success';
    case 'proceed_with_review':
      return 'border-status-warning/35 bg-status-warning/10 text-status-warning';
    case 'hold_for_audit':
    case 'insufficient_data':
      return 'border-status-danger/35 bg-status-danger/10 text-status-danger';
    default:
      return 'border-lavender/25 bg-lavender/10 text-lavender';
  }
}

export default function AIAgentsPage({ insights = [] }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('agents');

  // Campaign context selector
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState('');

  // Independent agent states
  const [trendResult, setTrendResult] = useState(null);
  const [intelResult, setIntelResult] = useState(null);
  const [auditorResult, setAuditorResult] = useState(null);
  const [decision, setDecision] = useState(null);

  const [running, setRunning] = useState({
    trend: false,
    intel: false,
    auditor: false,
    all: false,
  });
  const [errors, setErrors] = useState({
    trend: null,
    intel: null,
    auditor: null,
    all: null,
  });

  // Existing Q&A state (preserved)
  const [question, setQuestion] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hello! I am the Spend It Right planning agent. Ask me about creator ROI, budget allocation, or campaign risk — I query your live SQLite workspace data directly.',
      highlights: ['Live SQLite-grounded responses', 'Demo data clearly flagged'],
    },
  ]);

  useEffect(() => {
    listCampaigns()
      .then((data) => setCampaigns(data))
      .catch(() => setCampaigns([]));
  }, []);

  const campaignIdArg = selectedCampaignId ? Number(selectedCampaignId) : null;

  async function handleRunSingle(key) {
    setRunning((r) => ({ ...r, [key]: true }));
    setErrors((e) => ({ ...e, [key]: null, all: null }));
    try {
      if (key === 'trend') {
        const res = await runTrendScout(campaignIdArg);
        setTrendResult(res);
      } else if (key === 'intel') {
        const res = await runInfluencerIntel(campaignIdArg);
        setIntelResult(res);
      } else if (key === 'auditor') {
        const res = await runCampaignAuditor(campaignIdArg);
        setAuditorResult(res);
      }
      // Clear stale combined decision if an individual agent is re-run solo
      setDecision(null);
    } catch (err) {
      setErrors((e) => ({
        ...e,
        [key]: extractApiError(err, `Failed to execute ${key} agent.`),
      }));
    } finally {
      setRunning((r) => ({ ...r, [key]: false }));
    }
  }

  async function handleRunAll() {
    setRunning({ trend: true, intel: true, auditor: true, all: true });
    setErrors({ trend: null, intel: null, auditor: null, all: null });
    try {
      const unified = await runAllAgents(campaignIdArg);
      setTrendResult(unified.agent_results.trend_scout);
      setIntelResult(unified.agent_results.influencer_intel);
      setAuditorResult(unified.agent_results.campaign_auditor);
      setDecision(unified);
    } catch (err) {
      setErrors((e) => ({
        ...e,
        all: extractApiError(err, 'Failed to run all AI agents.'),
      }));
    } finally {
      setRunning({ trend: false, intel: false, auditor: false, all: false });
    }
  }

  async function submitQuestion(text) {
    const trimmed = text.trim();
    if (!trimmed || chatLoading) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');
    setChatLoading(true);
    try {
      const res = await askAIAgent(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          highlights: res.highlights || [],
          recommendedRoute: res.recommended_route,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            err.response?.data?.detail ||
            'Could not reach the AI agent endpoint. Verify FastAPI is running.',
          highlights: [],
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">AI Agents</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Three independent analysis agents feeding a unified Decision Engine — grounded in SQLite &amp; Phase 4 ML.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-status-warning/30 bg-status-warning/10 px-3 py-1 text-xs font-medium text-status-warning">
          <Database className="h-3.5 w-3.5" aria-hidden="true" />
          Synthetic Trend &amp; ML Data · No Live Social API
        </span>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('agents')}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium transition ${
              activeTab === 'agents'
                ? 'border-lavender/40 bg-violet-accent/25 text-white shadow-glow-sm'
                : 'border-lavender/15 bg-obsidian/50 text-ink-secondary hover:border-lavender/30 hover:text-white'
            }`}
          >
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            <span>3-Agent Decision System</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('qa')}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium transition ${
              activeTab === 'qa'
                ? 'border-lavender/40 bg-violet-accent/25 text-white shadow-glow-sm'
                : 'border-lavender/15 bg-obsidian/50 text-ink-secondary hover:border-lavender/30 hover:text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Workspace Q&amp;A</span>
          </button>
        </div>

        {activeTab === 'agents' ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select campaign context"
              value={selectedCampaignId}
              onChange={(e) => {
                setSelectedCampaignId(e.target.value);
                setDecision(null);
              }}
              className="rounded-xl border border-lavender/15 bg-obsidian/80 px-3 py-2 text-xs text-white outline-none focus:border-lavender/40"
            >
              <option value="" className="bg-obsidian">
                Workspace-Wide Analysis
              </option>
              {campaigns.map((c) => (
                <option key={c.id} value={String(c.id)} className="bg-obsidian">
                  {c.name} ({c.objective})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={running.all || running.trend || running.intel || running.auditor}
              onClick={handleRunAll}
              className="accent-button inline-flex items-center gap-2 px-4 py-2 text-xs"
            >
              {running.all ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Zap className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{running.all ? 'Running All Agents…' : 'Run All Agents'}</span>
            </button>
          </div>
        ) : null}
      </div>

      {activeTab === 'agents' ? (
        <div className="space-y-6">
          {errors.all ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-status-danger/35 bg-status-danger/10 px-4 py-3 text-xs text-status-danger"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errors.all}</span>
            </div>
          ) : null}

          {/* Three Independent Agent Cards */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <AgentCard
              title="Trend Scout"
              subtitle="Historical momentum, growth & objective relevance"
              icon={TrendingUp}
              result={trendResult}
              running={running.trend}
              error={errors.trend}
              onRun={() => handleRunSingle('trend')}
            />
            <AgentCard
              title="Influencer Intel"
              subtitle="Phase 4 ML predictions, rankings & cost efficiency"
              icon={Users}
              result={intelResult}
              running={running.intel}
              error={errors.intel}
              onRun={() => handleRunSingle('intel')}
            />
            <AgentCard
              title="Campaign Auditor"
              subtitle="Anomaly checks, data gaps, fit & risk scoring"
              icon={ShieldAlert}
              result={auditorResult}
              running={running.auditor}
              error={errors.auditor}
              onRun={() => handleRunSingle('auditor')}
            />
          </div>

          {/* Combined Decision Engine Panel */}
          <GlassCard className="p-6">
            <div className="flex flex-col gap-3 border-b border-lavender/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-accent to-lavender text-obsidian shadow-glow-sm">
                  <Scale className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    Unified Decision Engine
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Synthesizes all three agents, surfaces disagreements, and reconciles risk vs. reach.
                  </p>
                </div>
              </div>

              {decision ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${decisionBadge(
                      decision.recommended_action
                    )}`}
                  >
                    {decision.action_label}
                  </span>
                  <span className="rounded-full border border-lavender/20 bg-obsidian/70 px-3 py-1 font-mono text-xs text-white">
                    {decision.overall_confidence}% Confidence
                  </span>
                </div>
              ) : null}
            </div>

            {!decision ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-white">No unified decision yet</p>
                <p className="mx-auto mt-1 max-w-md text-xs text-ink-secondary">
                  Click <strong className="text-white">Run All Agents</strong> above to execute Trend Scout, Influencer Intel, and Campaign Auditor together and generate a combined recommendation.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                <div className="rounded-xl border border-lavender/20 bg-violet-accent/10 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-lavender">
                    Combined Recommendation{decision.campaign_name ? ` · ${decision.campaign_name}` : ''}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-white">
                    {decision.unified_recommendation}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Decision Reasons */}
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                      Reasoning
                    </p>
                    <ul className="space-y-2">
                      {decision.decision_reasons.map((reason) => (
                        <li
                          key={reason}
                          className="flex items-start gap-2 rounded-xl border border-lavender/10 bg-obsidian/50 px-3 py-2.5 text-xs leading-relaxed text-ink-secondary"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-success"
                            aria-hidden="true"
                          />
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Disagreements */}
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                      Cross-Agent Disagreements ({decision.disagreements.length})
                    </p>
                    {decision.disagreements.length === 0 ? (
                      <div className="rounded-xl border border-status-success/25 bg-status-success/10 px-4 py-3 text-xs text-status-success">
                        No conflicts detected — all three agents agree on the recommended direction.
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {decision.disagreements.map((d) => (
                          <li
                            key={`${d.agents}-${d.issue}`}
                            className="rounded-xl border border-status-warning/25 bg-status-warning/10 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-status-warning">{d.agents}</span>
                              <span className="rounded bg-obsidian/50 px-1.5 py-0.5 font-mono text-[10px] uppercase text-status-warning">
                                {d.severity}
                              </span>
                            </div>
                            <p className="mt-1 text-white/90">{d.issue}</p>
                            <p className="mt-1 text-[11px] text-ink-secondary">
                              Resolution: {d.resolution}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Recommended Shortlist */}
                {decision.recommended_creators?.length > 0 ? (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                      Cleared Shortlist (Post-Audit)
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {decision.recommended_creators.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-lavender/15 bg-obsidian/55 p-3.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-white">{c.name}</p>
                            <span className="rounded-full border border-lavender/20 bg-violet-accent/15 px-2 py-0.5 text-[10px] text-lavender">
                              {c.platform}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-ink-secondary">{c.category}</p>
                          <div className="mt-2.5 flex items-center justify-between font-mono text-[11px]">
                            <span className="text-white">
                              {formatNumber(c.expected_campaign_views, true)} views
                            </span>
                            <span className="text-status-success">
                              Score {c.ml_performance_score}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <p className="text-[11px] text-ink-secondary/80">{decision.disclaimer}</p>
              </div>
            )}
          </GlassCard>
        </div>
      ) : (
        /* Preserved Workspace Q&A Assistant */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <GlassCard className="flex h-[540px] flex-col p-5 lg:col-span-2">
            <div className="flex-1 space-y-4 overflow-y-auto pr-1">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-br from-violet-accent to-lavender font-medium text-obsidian'
                        : 'border border-lavender/15 bg-obsidian/70 text-white'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {msg.highlights?.length > 0 ? (
                      <ul className="mt-2.5 flex flex-wrap gap-1.5">
                        {msg.highlights.map((h) => (
                          <li
                            key={h}
                            className="rounded-full border border-lavender/20 bg-violet-accent/15 px-2.5 py-0.5 text-[11px] text-lavender"
                          >
                            {h}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {msg.recommendedRoute ? (
                      <button
                        type="button"
                        onClick={() => navigate(msg.recommendedRoute)}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-lavender transition hover:text-white"
                      >
                        <span>Open recommended view</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
              {chatLoading ? (
                <div className="flex items-center gap-2 text-xs text-ink-secondary">
                  <Loader2 className="h-4 w-4 animate-spin text-lavender" />
                  Analyzing workspace data…
                </div>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-lavender/10 pt-3">
              {PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => submitQuestion(p)}
                  className="rounded-full border border-lavender/15 bg-lavender/5 px-3 py-1 text-[11px] text-ink-secondary transition hover:border-lavender/35 hover:text-white"
                >
                  {p}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion(question);
              }}
              className="mt-3 flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about top creators, risks, or budget allocation…"
                className="flex-1 rounded-xl border border-lavender/20 bg-obsidian/80 px-4 py-2.5 text-sm text-white placeholder-ink-secondary/60 outline-none focus:border-lavender/50"
              />
              <button
                type="submit"
                disabled={chatLoading || !question.trim()}
                className="accent-button inline-flex items-center gap-2 px-4 py-2.5 text-sm"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Ask</span>
              </button>
            </form>
          </GlassCard>

          <GlassCard className="space-y-3 p-5">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-lavender" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Active Agent Signals</h2>
            </div>
            {insights.map((ins) => (
              <div
                key={ins.id}
                className="rounded-xl border border-lavender/10 bg-obsidian/55 p-3.5"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-lavender">
                  <Sparkles className="h-3 w-3" />
                  <span className="uppercase">{ins.kind}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-white">{ins.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                  {ins.description}
                </p>
              </div>
            ))}
          </GlassCard>
        </div>
      )}
    </div>
  );
}
