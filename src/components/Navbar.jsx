import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Loader2,
  Menu,
  PlusCircle,
  Sparkles,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useCombo } from '../context/ComboContext';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/setup', label: '1. Group Setup' },
  { to: '/combos', label: '2. Smart Combos' },
  { to: '/customize', label: '3. Customize' },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const {
    groupId,
    groupCode,
    groupConfig,
    isOrderLocked,
    backendStatus,
    loading,
    clearGroupSession,
    startInteractiveDemo,
  } = useCombo();
  const navigate = useNavigate();
  const navLinks = isOrderLocked
    ? [
        { to: '/', label: 'Home' },
        { to: '/setup', label: '1. Group Setup' },
        { to: '/order-confirmed', label: 'Order Confirmed' },
      ]
    : NAV_LINKS;
  // Keep top bar clean across all pages without removing underlying functionality.
  const hideTopActions = true;

  const handleStartNewGroup = () => {
    clearGroupSession();
    setMobileOpen(false);
    navigate('/setup');
  };

  const handleTryDemo = async () => {
    const res = await startInteractiveDemo();
    setMobileOpen(false);
    if (res.ok) {
      navigate('/combos');
    }
  };

  const statusDotColor = !backendStatus.checked
    ? 'bg-gray-400'
    : !backendStatus.reachable
    ? 'bg-red-500'
    : backendStatus.databaseConnected
    ? 'bg-[#0F8A65]'
    : 'bg-amber-500';

  const statusTitle = !backendStatus.checked
    ? 'Checking backend...'
    : !backendStatus.reachable
    ? 'Backend offline'
    : backendStatus.databaseConnected
    ? 'Backend & MongoDB connected'
    : 'Backend running (MongoDB disconnected)';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#EFE6DC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-[72px] gap-3">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FC8019] to-[#E85D04] flex items-center justify-center shadow-md shadow-[#FC8019]/25 group-hover:scale-105 transition-transform">
              <UtensilsCrossed className="w-5 h-5 text-white" />
            </div>
            <div className="leading-tight">
              <span className="font-display font-extrabold text-xl tracking-tight text-[#1C1C1E]">
                Combo<span className="text-[#FC8019]">Crew</span>
              </span>
              <p className="text-[10px] font-medium text-gray-500 hidden sm:block">
                Different Tastes. One Smart Combo.
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1 bg-[#FFF7EE] p-1.5 rounded-full border border-[#F0E4D7]">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-[#FC8019] text-white shadow-sm'
                      : 'text-[#4B5563] hover:text-[#1C1C1E] hover:bg-white/70'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Actions (hidden on Home and Group Setup pages) */}
          {!hideTopActions && (
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white border border-[#EFE6DC] text-[11px] font-medium text-gray-600"
                title={statusTitle}
              >
                <span className={`w-2 h-2 rounded-full ${statusDotColor}`} />
                <span className="hidden xl:inline">
                  {backendStatus.databaseConnected
                    ? 'DB Connected'
                    : backendStatus.reachable
                    ? 'DB Setup Needed'
                    : 'API Offline'}
                </span>
              </div>

              <Link
                to={groupId ? '/combos' : '/setup'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF7EE] border border-[#F0E4D7] text-xs font-semibold text-[#1C1C1E] hover:border-[#FC8019]/50 transition-colors tabular-nums"
                title={
                  groupId
                    ? `Saved Group Code: ${groupCode}`
                    : 'Create a group on Step 1'
                }
              >
                <Users className="w-3.5 h-3.5 text-[#FC8019]" />
                {groupCode && (
                  <span className="px-1.5 py-0.5 rounded bg-[#FC8019]/15 text-[#C85600] text-[10px] font-bold">
                    {groupCode}
                  </span>
                )}
                <span>{groupConfig.memberCount}</span>
                <span className="text-gray-300">•</span>
                <span>₹{Number(groupConfig.totalBudget || 0).toLocaleString('en-IN')}</span>
              </Link>

              <button
                type="button"
                disabled={loading.saving}
                onClick={handleTryDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FFF3E8] hover:bg-[#FCE5CE] border border-[#FC8019]/35 text-[#C85600] text-xs font-bold transition-all cursor-pointer"
                title="Launch non-destructive interactive hackathon demo"
              >
                {loading.saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#FC8019]" />
                )}
                <span>Try Demo</span>
              </button>

              <button
                type="button"
                onClick={handleStartNewGroup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#1C1C1E] hover:bg-[#2F2F33] text-white text-xs font-semibold transition-all cursor-pointer shadow-sm"
              >
                <PlusCircle className="w-3.5 h-3.5 text-[#FC8019]" />
                <span>New Group</span>
              </button>
            </div>
          )}

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden p-2 rounded-xl border border-[#EFE6DC] bg-white text-[#1C1C1E] hover:bg-[#FFF7EE] transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#EFE6DC] bg-white px-4 py-4 space-y-2 shadow-lg">
          {!hideTopActions && (
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FFF7EE] border border-[#F0E4D7] text-xs font-semibold mb-2 tabular-nums">
              <span className="flex items-center gap-1.5 text-[#1C1C1E]">
                <Users className="w-4 h-4 text-[#FC8019]" />
                {groupConfig.groupName} ({groupConfig.memberCount})
              </span>
              <span className="text-[#C85600]">
                {groupCode ? `${groupCode} • ` : ''}₹
                {Number(groupConfig.totalBudget || 0).toLocaleString('en-IN')}
              </span>
            </div>
          )}

          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#FC8019] text-white'
                    : 'text-[#1C1C1E] hover:bg-[#FFF7EE]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}

          {!hideTopActions && (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                disabled={loading.saving}
                onClick={handleTryDemo}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFF3E8] border border-[#FC8019]/35 text-[#C85600] text-sm font-bold cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#FC8019]" />
                <span>Try Demo</span>
              </button>
              <button
                type="button"
                onClick={handleStartNewGroup}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1C1C1E] text-white text-sm font-semibold cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 text-[#FC8019]" />
                <span>New Group</span>
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
