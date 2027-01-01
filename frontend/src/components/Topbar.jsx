import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  ChevronDown,
  Menu,
  Plus,
  Search,
  User,
} from 'lucide-react';
import { globalSearch } from '../services/dashboardService';

const WORKSPACES = [
  'Apex Studio · Q4',
  'Northstar Labs · Launch',
  'Aura Global · Brand',
];

export default function Topbar({
  workspace,
  onChangeWorkspace,
  notifications = [],
  onNewCampaign,
  mobileOpen,
  onOpenMobileMenu,
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);
  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const wsRef = useRef(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults(null);
      return undefined;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await globalSearch(trimmed);
        setSearchResults(res);
      } catch {
        setSearchResults({ campaigns: [], influencers: [] });
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    function handleOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (wsRef.current && !wsRef.current.contains(e.target)) setWsOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const hasResults =
    searchResults &&
    (searchResults.campaigns.length > 0 || searchResults.influencers.length > 0);

  return (
    <header className="glass-panel sticky top-0 z-20 border-b px-4 py-3 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between gap-3">
        {/* Left: Mobile Menu + Search */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-expanded={mobileOpen}
            aria-label="Open navigation menu"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-lavender/15 bg-lavender/5 text-ink-secondary transition hover:border-lavender/30 hover:text-white lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div ref={searchRef} className="relative w-full max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search campaigns, creators…"
              aria-label="Search campaigns and influencers"
              className="w-full rounded-xl border border-lavender/15 bg-obsidian/65 py-2 pl-9 pr-3 text-sm text-white placeholder-ink-secondary/70 outline-none transition focus:border-lavender/40 focus:ring-2 focus:ring-violet-accent/20"
            />

            {searchOpen && query.trim().length > 0 ? (
              <div className="glass-card absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden p-2 shadow-glow">
                {!searchResults ? (
                  <p className="px-3 py-2 text-xs text-ink-secondary">Searching…</p>
                ) : !hasResults ? (
                  <p className="px-3 py-2 text-xs text-ink-secondary">
                    No matches for &ldquo;{query}&rdquo;.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {searchResults.campaigns.length > 0 ? (
                      <div>
                        <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                          Campaigns
                        </p>
                        {searchResults.campaigns.map((c) => (
                          <button
                            key={`c-${c.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setQuery('');
                              navigate(`/campaigns/${c.id}`);
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-white transition hover:bg-lavender/10"
                          >
                            <span className="truncate font-medium">{c.name}</span>
                            <span className="ml-2 text-ink-secondary">{c.status}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {searchResults.influencers.length > 0 ? (
                      <div>
                        <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                          Influencers
                        </p>
                        {searchResults.influencers.map((inf) => (
                          <button
                            key={`i-${inf.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setQuery('');
                              navigate('/influencers');
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-white transition hover:bg-lavender/10"
                          >
                            <span className="truncate font-medium">{inf.name}</span>
                            <span className="ml-2 text-lavender">{inf.handle}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>

        {/* Right: Workspace + Notifications + Profile + New Campaign */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {/* Workspace Selector */}
          <div ref={wsRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setWsOpen((o) => !o)}
              className="ghost-button inline-flex items-center gap-2 px-3 py-2 text-xs font-medium"
            >
              <Building2 className="h-3.5 w-3.5 text-lavender" aria-hidden="true" />
              <span className="max-w-[140px] truncate">{workspace}</span>
              <ChevronDown className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
            </button>
            {wsOpen ? (
              <div className="glass-card absolute right-0 top-full z-40 mt-2 w-56 p-1.5 shadow-glow">
                {WORKSPACES.map((ws) => (
                  <button
                    key={ws}
                    type="button"
                    onClick={() => {
                      onChangeWorkspace(ws);
                      setWsOpen(false);
                    }}
                    className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-xs transition ${
                      ws === workspace
                        ? 'bg-violet-accent/20 font-medium text-white'
                        : 'text-ink-secondary hover:bg-lavender/10 hover:text-white'
                    }`}
                  >
                    {ws}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Notifications */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Notifications"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-lavender/15 bg-lavender/5 text-ink-secondary transition hover:border-lavender/30 hover:text-white"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {notifications.length > 0 ? (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-lavender shadow-[0_0_8px_#B99AFF]" />
              ) : null}
            </button>
            {notifOpen ? (
              <div className="glass-card absolute right-0 top-full z-40 mt-2 w-80 max-w-[90vw] p-3 shadow-glow">
                <p className="mb-2 px-1 text-xs font-semibold text-white">Notifications</p>
                {notifications.length === 0 ? (
                  <p className="px-1 py-3 text-xs text-ink-secondary">All caught up.</p>
                ) : (
                  <div className="space-y-2">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate(n.route || '/');
                        }}
                        className="block w-full rounded-xl border border-lavender/10 bg-obsidian/55 p-2.5 text-left transition hover:border-lavender/30"
                      >
                        <p className="text-xs font-medium text-white">{n.title}</p>
                        <p className="mt-0.5 text-[11px] text-ink-secondary">{n.message}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* User Profile */}
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="hidden items-center gap-2 rounded-xl border border-lavender/15 bg-obsidian/60 px-2.5 py-1.5 transition hover:border-lavender/30 sm:inline-flex"
            title="Account & workspace settings"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-violet-accent to-lavender text-obsidian">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <span className="hidden text-xs font-medium text-white xl:inline">
              Alex Morgan
            </span>
          </button>

          {/* New Campaign CTA */}
          <button
            type="button"
            onClick={onNewCampaign}
            className="accent-button inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:px-4"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">New Campaign</span>
          </button>
        </div>
      </div>
    </header>
  );
}
