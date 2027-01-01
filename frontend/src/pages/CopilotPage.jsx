import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  User,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import GlassCard from '../components/GlassCard';
import {
  approveCopilotStrategy,
  getCopilotStatus,
  listCampaigns,
  sendCopilotMessage,
} from '../services/dashboardService';
import { extractApiError, formatINR, formatNumber } from '../utils/format';

const SAMPLE_QUESTIONS = [
  'Why did you select Devon Brooks instead of Sora Takahashi?',
  'Which creator has the best predicted cost efficiency?',
  'What are the biggest risks in this campaign?',
  'What happens if I reduce the budget to ₹6 lakh?',
  'Which trends are suitable for this campaign?',
  'Show me a lower-risk budget allocation.',
];

const FEEDBACK_COMMANDS = [
  'Exclude Sora Takahashi',
  'Increase allocation to Maya Lin',
  'Prioritize low-risk creators',
  'Prioritize campaign reach',
  'Reduce total budget to ₹80,000',
];

function buildComparisonChart(prevAlloc, revAlloc) {
  if (!prevAlloc || !revAlloc) return [];
  const prevMap = new Map(
    (prevAlloc.allocations || []).map((a) => [a.name, a.recommended_investment])
  );
  const revMap = new Map(
    (revAlloc.allocations || []).map((a) => [a.name, a.recommended_investment])
  );
  const names = Array.from(new Set([...prevMap.keys(), ...revMap.keys()]));
  return names.map((name) => ({
    name: name.split(' ')[0],
    Previous: prevMap.get(name) || 0,
    Revised: revMap.get(name) || 0,
  }));
}

function makeWelcomeMessage() {
  return {
    id: 'welcome',
    role: 'assistant',
    answer:
      'Welcome to your AI Campaign Co-Pilot. Ask me to explain creator selections, compare cost efficiency, assess risks, inspect trends, or test strategy changes like reducing your budget to ₹6 lakh or excluding a creator. I query your live SQLite workspace, Phase 4 ML models, Phase 5 AI agents, and Phase 6 SciPy optimizer — and ask for your approval before finalizing changes.',
    intent: 'welcome',
    engine: 'system',
    evidence: [
      'Grounded strictly in backend SQLite, ML & optimizer data',
      'No numbers fabricated; synthetic/demo data flagged',
    ],
    warnings: [],
    metrics: [],
    requires_approval: false,
    approval_status: null,
  };
}

export default function CopilotPage({ onChanged }) {
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [llmStatus, setLlmStatus] = useState(null);
  const [sessionState, setSessionState] = useState(null);
  const [messages, setMessages] = useState([makeWelcomeMessage()]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState(null);
  const [approvalBusyId, setApprovalBusyId] = useState(null);
  const [persistBudget, setPersistBudget] = useState(false);
  const scrollEndRef = useRef(null);

  useEffect(() => {
    listCampaigns()
      .then((data) => setCampaigns(data))
      .catch(() => setCampaigns([]));
    getCopilotStatus()
      .then((st) => setLlmStatus(st))
      .catch(() => setLlmStatus({ llm_configured: false, mode: 'deterministic_fallback' }));
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => String(c.id) === selectedCampaignId) || null,
    [campaigns, selectedCampaignId]
  );

  async function handleSend(text) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    setLastFailedPrompt(null);
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const historyPayload = messages
        .filter((m) => m.id !== 'welcome')
        .slice(-6)
        .map((m) => ({
          role: m.role,
          content: m.role === 'user' ? m.content : m.answer,
        }));

      const res = await sendCopilotMessage({
        message: trimmed,
        campaign_id: selectedCampaignId ? Number(selectedCampaignId) : null,
        session_state: sessionState,
        conversation_history: historyPayload,
      });

      if (res.session_state && !res.requires_approval) {
        setSessionState(res.session_state);
      } else if (!sessionState && res.session_state) {
        setSessionState(res.session_state);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          ...res,
          approval_status: res.requires_approval ? 'pending' : null,
        },
      ]);
    } catch (err) {
      const msg = extractApiError(err, 'Failed to get a response from the AI Co-Pilot.');
      setError(msg);
      setLastFailedPrompt(trimmed);
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(msg) {
    if (!msg.proposed_state) return;
    setApprovalBusyId(msg.id);
    setError(null);
    try {
      const res = await approveCopilotStrategy({
        proposed_state: msg.proposed_state,
        campaign_id: selectedCampaignId ? Number(selectedCampaignId) : null,
        persist_budget_to_campaign: Boolean(persistBudget && selectedCampaignId),
      });
      setSessionState(res.session_state);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id ? { ...m, approval_status: 'approved', approval_note: res.message } : m
        )
      );
      if (res.updated_campaign) {
        setCampaigns((prev) =>
          prev.map((c) =>
            c.id === res.updated_campaign.id ? { ...c, budget: res.updated_campaign.budget } : c
          )
        );
        onChanged?.();
      }
    } catch (err) {
      setError(extractApiError(err, 'Failed to approve strategy update.'));
    } finally {
      setApprovalBusyId(null);
    }
  }

  function handleReject(msgId) {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              approval_status: 'rejected',
              approval_note: 'Kept the previous allocation unchanged.',
            }
          : m
      )
    );
  }

  function handleReset() {
    setMessages([makeWelcomeMessage()]);
    setSessionState(null);
    setError(null);
    setLastFailedPrompt(null);
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">AI Campaign Co-Pilot</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Ask questions about recommendations, run what-if scenarios, and refine budgets with manager approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              llmStatus?.llm_configured
                ? 'border-status-success/30 bg-status-success/10 text-status-success'
                : 'border-lavender/25 bg-violet-accent/15 text-lavender'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            {llmStatus?.llm_configured
              ? `LLM Connected (${llmStatus.provider})`
              : 'Deterministic Grounded Fallback'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-status-warning/30 bg-status-warning/10 px-3 py-1 text-xs font-medium text-status-warning">
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            Synthetic / Demo Data
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Chat Column */}
        <GlassCard className="flex h-[700px] flex-col overflow-hidden lg:col-span-8">
          {/* Assistant Profile Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lavender/10 bg-obsidian/55 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-accent to-lavender text-obsidian shadow-glow-sm">
                <Bot className="h-5 w-5" aria-hidden="true" />
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-obsidian bg-status-success" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Spend It Right Co-Pilot</p>
                <p className="text-[11px] text-ink-secondary">
                  {activeCampaign
                    ? `Context: ${activeCampaign.name} (${activeCampaign.objective})`
                    : 'Context: Workspace-wide analysis'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Select campaign context"
                value={selectedCampaignId}
                onChange={(e) => {
                  setSelectedCampaignId(e.target.value);
                  setSessionState(null);
                }}
                className="max-w-[200px] rounded-xl border border-lavender/15 bg-obsidian/80 px-2.5 py-1.5 text-xs text-white outline-none focus:border-lavender/40"
              >
                <option value="" className="bg-obsidian">Workspace-wide</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={String(c.id)} className="bg-obsidian">
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleReset}
                title="Reset conversation"
                className="ghost-button inline-flex h-8 w-8 items-center justify-center"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex items-end justify-end gap-2.5">
                    <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-gradient-to-br from-violet-accent to-lavender px-4 py-2.5 text-sm font-medium text-obsidian">
                      {msg.content}
                    </div>
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-lavender/25 bg-obsidian text-lavender">
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                  </div>
                );
              }

              const chartData = buildComparisonChart(
                msg.previous_allocation,
                msg.revised_allocation
              );

              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-accent/20 text-lavender">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="w-full max-w-[92%] space-y-3 rounded-2xl rounded-tl-sm border border-lavender/15 bg-obsidian/70 p-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-wider text-ink-secondary">
                      <span className="rounded bg-violet-accent/20 px-1.5 py-0.5 font-mono text-lavender">
                        {msg.intent?.replace(/_/g, ' ') || 'assistant'}
                      </span>
                      {msg.engine && msg.engine !== 'system' ? (
                        <span className="rounded bg-lavender/10 px-1.5 py-0.5 font-mono">
                          {msg.engine}
                        </span>
                      ) : null}
                    </div>

                    <p className="leading-relaxed text-white">{msg.answer}</p>

                    {/* Structured Metrics */}
                    {msg.metrics?.length > 0 ? (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {msg.metrics.map((m) => (
                          <div
                            key={m.label}
                            className="rounded-xl border border-lavender/10 bg-surface/70 px-3 py-2"
                          >
                            <p className="text-[10px] text-ink-secondary">{m.label}</p>
                            <p className="mt-0.5 truncate font-mono text-xs font-semibold text-white">
                              {m.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {/* Evidence */}
                    {msg.evidence?.length > 0 ? (
                      <ul className="space-y-1">
                        {msg.evidence.map((ev) => (
                          <li
                            key={ev}
                            className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-secondary"
                          >
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-lavender" aria-hidden="true" />
                            <span>{ev}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {/* Previous vs Revised Allocation Comparison + Approval */}
                    {msg.previous_allocation && msg.revised_allocation ? (
                      <div className="rounded-xl border border-lavender/20 bg-surface/65 p-3.5">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-white">
                            Previous vs. Revised Allocation
                          </p>
                          <div className="flex flex-wrap gap-3 font-mono text-[11px]">
                            <span className="text-ink-secondary">
                              Views: {formatNumber(msg.previous_allocation.predicted_total_views, true)} →{' '}
                              <strong className="text-status-success">
                                {formatNumber(msg.revised_allocation.predicted_total_views, true)}
                              </strong>
                            </span>
                            <span className="text-ink-secondary">
                              Risk: {msg.previous_allocation.portfolio_risk_score} →{' '}
                              <strong className="text-lavender">
                                {msg.revised_allocation.portfolio_risk_score}
                              </strong>
                            </span>
                          </div>
                        </div>

                        {chartData.length > 0 ? (
                          <div className="h-44 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={chartData} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                                <CartesianGrid stroke="rgba(185,154,255,0.08)" strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="name" stroke="#A8A2B8" fontSize={10} tickLine={false} axisLine={false} />
                                <YAxis
                                  stroke="#A8A2B8"
                                  fontSize={10}
                                  tickLine={false}
                                  axisLine={false}
                                  tickFormatter={(v) => formatINR(v, true)}
                                />
                                <Tooltip
                                  formatter={(val) => formatINR(val)}
                                  contentStyle={{
                                    backgroundColor: '#12101B',
                                    border: '1px solid rgba(185,154,255,0.3)',
                                    borderRadius: '10px',
                                    fontSize: '11px',
                                  }}
                                />
                                <Legend wrapperStyle={{ fontSize: '10px' }} />
                                <Bar dataKey="Previous" fill="#475569" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="Revised" fill="#B99AFF" radius={[4, 4, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        ) : null}

                        {/* Approval Bar */}
                        {msg.approval_status === 'pending' ? (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-lavender/10 pt-3">
                            {selectedCampaignId ? (
                              <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-ink-secondary">
                                <input
                                  type="checkbox"
                                  checked={persistBudget}
                                  onChange={(e) => setPersistBudget(e.target.checked)}
                                  className="accent-violet-accent"
                                />
                                Update campaign budget in SQLite
                              </label>
                            ) : (
                              <span className="text-[11px] text-ink-secondary">
                                Approve to apply this revised plan to the session?
                              </span>
                            )}
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={approvalBusyId === msg.id}
                                onClick={() => handleReject(msg.id)}
                                className="ghost-button inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
                              >
                                <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                                Keep Previous
                              </button>
                              <button
                                type="button"
                                disabled={approvalBusyId === msg.id}
                                onClick={() => handleApprove(msg)}
                                className="accent-button inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                              >
                                {approvalBusyId === msg.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                Approve Changes
                              </button>
                            </div>
                          </div>
                        ) : msg.approval_status === 'approved' ? (
                          <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-status-success/30 bg-status-success/10 px-2.5 py-1.5 text-[11px] font-medium text-status-success">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {msg.approval_note || 'Strategy approved.'}
                          </div>
                        ) : msg.approval_status === 'rejected' ? (
                          <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-lavender/20 bg-lavender/10 px-2.5 py-1.5 text-[11px] text-ink-secondary">
                            {msg.approval_note || 'Kept previous plan.'}
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {/* Warnings */}
                    {msg.warnings?.length > 0 ? (
                      <div className="space-y-1 border-t border-lavender/10 pt-2">
                        {msg.warnings.map((w) => (
                          <p key={w} className="text-[10px] leading-relaxed text-status-warning/90">
                            ⚠ {w}
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {loading ? (
              <div className="flex items-center gap-2.5 text-xs text-ink-secondary">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-accent/20 text-lavender">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                </div>
                <span className="rounded-xl border border-lavender/15 bg-obsidian/60 px-3.5 py-2">
                  Analyzing campaign data, ML forecasts &amp; optimizer…
                </span>
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-status-danger/35 bg-status-danger/10 px-3.5 py-2.5 text-xs text-status-danger"
              >
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {error}
                </span>
                {lastFailedPrompt ? (
                  <button
                    type="button"
                    onClick={() => handleSend(lastFailedPrompt)}
                    className="rounded-lg border border-status-danger/30 px-2.5 py-1 text-[11px] font-medium hover:bg-status-danger/20"
                  >
                    Retry
                  </button>
                ) : null}
              </div>
            ) : null}

            <div ref={scrollEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(input);
            }}
            className="flex gap-2 border-t border-lavender/10 bg-obsidian/60 p-4"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              placeholder="Ask about creators, risks, trends, or say 'Reduce budget to ₹6 lakh'…"
              className="flex-1 rounded-xl border border-lavender/20 bg-obsidian/80 px-4 py-2.5 text-sm text-white placeholder-ink-secondary/60 outline-none focus:border-lavender/50 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="accent-button inline-flex items-center gap-2 px-4 py-2.5 text-sm"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </GlassCard>

        {/* Right Side Panel */}
        <div className="space-y-4 lg:col-span-4">
          <GlassCard className="p-5">
            <h2 className="text-sm font-semibold text-white">Suggested Questions</h2>
            <div className="mt-3 space-y-2">
              {SAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSend(q)}
                  className="block w-full rounded-xl border border-lavender/15 bg-obsidian/55 px-3 py-2 text-left text-xs text-ink-secondary transition hover:border-lavender/35 hover:bg-lavender/5 hover:text-white disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="p-5">
            <h2 className="text-sm font-semibold text-white">Quick Strategy Commands</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {FEEDBACK_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSend(cmd)}
                  className="rounded-full border border-lavender/20 bg-violet-accent/10 px-3 py-1.5 text-[11px] font-medium text-lavender transition hover:border-lavender/45 hover:bg-violet-accent/20 hover:text-white disabled:opacity-50"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="p-5">
            <h2 className="text-sm font-semibold text-white">Active Session Strategy</h2>
            {sessionState ? (
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between text-ink-secondary">
                  <span>Budget</span>
                  <span className="font-mono text-white">{formatINR(sessionState.total_budget)}</span>
                </div>
                <div className="flex justify-between text-ink-secondary">
                  <span>Objective</span>
                  <span className="text-white">{sessionState.objective}</span>
                </div>
                <div className="flex justify-between text-ink-secondary">
                  <span>Risk Profile</span>
                  <span className="capitalize text-lavender">{sessionState.risk_tolerance}</span>
                </div>
                <div className="flex justify-between text-ink-secondary">
                  <span>Reserve Holdback</span>
                  <span className="font-mono text-white">{sessionState.reserve_pct}%</span>
                </div>
                <div className="flex justify-between text-ink-secondary">
                  <span>Max Risk Score</span>
                  <span className="font-mono text-white">{sessionState.max_acceptable_risk}/100</span>
                </div>
                <div className="flex justify-between text-ink-secondary">
                  <span>Manually Excluded</span>
                  <span className="font-mono text-white">
                    {sessionState.excluded_creator_ids?.length || 0}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-ink-secondary">
                Send your first message to initialize the live strategy context.
              </p>
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
