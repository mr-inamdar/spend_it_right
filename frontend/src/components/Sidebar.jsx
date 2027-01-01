import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bot,
  FileBarChart2,
  LayoutDashboard,
  Megaphone,
  MessageSquareText,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import StatusBadge from './StatusBadge';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/campaigns', label: 'Campaigns', icon: Megaphone },
  { to: '/influencers', label: 'Influencers', icon: Users },
  { to: '/ai-agents', label: 'AI Agents', icon: Bot },
  { to: '/budget-optimizer', label: 'Budget Optimizer', icon: SlidersHorizontal },
  { to: '/copilot', label: 'AI Co-Pilot', icon: MessageSquareText },
  { to: '/reports', label: 'Reports', icon: FileBarChart2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ status, mobileOpen, onClose }) {
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onClose]);

  const navContent = (
    <div className="flex h-full flex-col">
      {/* Brand Logo */}
      <div className="flex items-center justify-between border-b border-lavender/10 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-accent to-lavender text-obsidian shadow-glow-sm">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">
              Spend It Right
            </p>
            <p className="text-[11px] font-medium text-ink-secondary">
              AI Marketing Suite
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-ink-secondary transition hover:bg-lavender/10 hover:text-white lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Primary" className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-widest text-ink-secondary/70">
          Platform
        </p>
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onClose}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'border border-lavender/25 bg-gradient-to-r from-violet-accent/25 to-lavender/10 text-white shadow-glow-sm'
                  : 'border border-transparent text-ink-secondary hover:border-lavender/15 hover:bg-lavender/5 hover:text-white'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`h-4 w-4 transition ${
                    isActive ? 'text-lavender' : 'text-ink-secondary group-hover:text-lavender'
                  }`}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer API Status */}
      <div className="border-t border-lavender/10 p-4">
        <div className="rounded-xl border border-lavender/15 bg-obsidian/60 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-secondary">API Engine</span>
            <StatusBadge status={status} />
          </div>
          <p className="mt-2 font-mono text-[11px] text-ink-secondary/80">
            SQLite · FastAPI
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="glass-panel hidden w-64 shrink-0 border-r lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block">
        {navContent}
      </aside>

      <div
        className={`fixed inset-0 z-40 transition-opacity duration-200 lg:hidden ${
          mobileOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className="absolute inset-0 bg-black/65 backdrop-blur-sm"
          onClick={onClose}
        />
        <aside
          className={`glass-panel absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r transition-transform duration-200 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          {navContent}
        </aside>
      </div>
    </>
  );
}
