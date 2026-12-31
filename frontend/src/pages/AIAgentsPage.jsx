import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bot, Loader2, Send, Sparkles } from 'lucide-react';
import GlassCard from '../components/GlassCard';
import { askAIAgent } from '../services/dashboardService';

const PROMPTS = [
  'Which creators have the highest predicted ROI?',
  'How should I optimize my total campaign budget?',
  'Which campaigns carry the highest risk right now?',
  'Give me a summary of my current workspace.',
];

export default function AIAgentsPage({ insights = [] }) {
  const navigate = useNavigate();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hello! I am the Spend It Right planning agent. Ask me about creator ROI, budget allocation, or campaign risk — I query your live SQLite workspace data directly.',
      highlights: ['Live SQLite-grounded responses', 'Demo data clearly flagged'],
    },
  ]);

  async function submitQuestion(text) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');
    setLoading(true);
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
          text: err.response?.data?.detail || 'Could not reach the AI agent endpoint. Verify FastAPI is running.',
          highlights: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">AI Agents</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Query your creator roster, budget plans, and risk signals with data-grounded recommendations.
        </p>
      </div>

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
            {loading ? (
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
              disabled={loading || !question.trim()}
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
    </div>
  );
}
