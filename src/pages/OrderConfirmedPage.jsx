import { useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  Hash,
  Lock,
  PlusCircle,
  ShieldCheck,
  Store,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useCombo } from '../context/ComboContext';
import DietaryBadge, { DietaryIcon } from '../components/DietaryBadge';
import { isVegDish } from '../utils/comboEngine';

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

function formatDateTime(value) {
  if (!value) return 'Just now';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

const CONFETTI_DOTS = [
  { left: '8%', top: '16%', bg: '#FC8019', delay: '0s' },
  { left: '18%', top: '28%', bg: '#0F8A65', delay: '0.15s' },
  { left: '28%', top: '10%', bg: '#FBBF24', delay: '0.3s' },
  { left: '72%', top: '12%', bg: '#0F8A65', delay: '0.2s' },
  { left: '82%', top: '26%', bg: '#FC8019', delay: '0.05s' },
  { left: '90%', top: '18%', bg: '#F43F5E', delay: '0.35s' },
  { left: '12%', top: '76%', bg: '#6366F1', delay: '0.25s' },
  { left: '88%', top: '74%', bg: '#FBBF24', delay: '0.1s' },
];

export default function OrderConfirmedPage() {
  const {
    groupId,
    isOrderLocked,
    confirmedOrder,
    loading,
    clearGroupSession,
    fetchGroupById,
  } = useCombo();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectedFromLocked = Boolean(location.state?.redirectedFromLocked);

  // Re-verify persisted locked order from backend on mount when groupId exists
  useEffect(() => {
    if (groupId && !confirmedOrder) {
      fetchGroupById(groupId);
    }
  }, [groupId, confirmedOrder, fetchGroupById]);

  const cleanRestaurantName = String(confirmedOrder?.restaurantName || 'Selected Restaurant').replace(
    /\s*\(Sample\)\s*/i,
    ''
  );

  const groupedItems = useMemo(() => {
    const items = confirmedOrder?.items || [];
    const veg = items.filter((i) => isVegDish(i));
    const nonVeg = items.filter((i) => !isVegDish(i));
    return { veg, nonVeg };
  }, [confirmedOrder]);

  const handleStartNewGroup = () => {
    clearGroupSession();
    navigate('/setup');
  };

  if (loading.group && !confirmedOrder) {
    return (
      <div className="bg-[#FFFBF5] min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-16">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-full border-4 border-[#FC8019]/25 border-t-[#FC8019] animate-spin mx-auto" />
          <p className="font-display font-bold text-base text-[#1C1C1E]">
            Loading confirmed order details...
          </p>
        </div>
      </div>
    );
  }

  if (!isOrderLocked || !confirmedOrder) {
    return (
      <div className="bg-[#FFFBF5] min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full bg-white rounded-3xl p-8 border border-[#EFE6DC] shadow-sm text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF3E8] text-[#FC8019] flex items-center justify-center mx-auto">
            <UtensilsCrossed className="w-7 h-7" />
          </div>
          <h1 className="font-display font-extrabold text-2xl text-[#1C1C1E]">
            No Confirmed Order Yet
          </h1>
          <p className="text-sm text-[#6B7280]">
            Complete Group Setup, pick a complete group combo, and confirm your order to view your locked order summary here.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/setup"
              className="px-6 py-3 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] text-white font-display font-bold text-sm shadow-lg shadow-[#FC8019]/25"
            >
              Go to Group Setup
            </Link>
            <Link
              to="/combos"
              className="px-6 py-3 rounded-full bg-white border border-[#E5D8CA] hover:border-[#FC8019] text-[#1C1C1E] font-display font-bold text-sm"
            >
              Browse Smart Combos
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const vegCount = Number(confirmedOrder.vegCount || 0);
  const nonVegCount = Number(confirmedOrder.nonVegCount || 0);
  const totalMembers = Number(confirmedOrder.totalMembers || vegCount + nonVegCount || 0);
  const finalTotal = Number(confirmedOrder.finalTotal || 0);
  const pricePerPerson = Number(
    confirmedOrder.pricePerPerson || (totalMembers > 0 ? finalTotal / totalMembers : 0)
  );
  const memberPlatters = confirmedOrder.memberPlatters || [];

  return (
    <div className="bg-[#FFFBF5] min-h-[calc(100vh-140px)] pb-20">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
        {/* Always show locked notice clearly, especially if redirected from /customize */}
        <div
          className={`rounded-2xl px-4 py-3.5 border flex items-start sm:items-center gap-2.5 text-xs sm:text-sm font-semibold ${
            redirectedFromLocked
              ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
              : 'bg-[#1C1C1E] border-[#1C1C1E] text-white'
          }`}
        >
          <Lock
            className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
              redirectedFromLocked ? 'text-[#B45309]' : 'text-[#FC8019]'
            }`}
          />
          <span>
            This order has already been confirmed and can no longer be modified.
          </span>
        </div>

        {/* Celebratory Hero Card */}
        <section className="relative overflow-hidden rounded-3xl bg-white border border-[#EFE6DC] shadow-lg p-7 sm:p-10 text-center space-y-4">
          {/* Subtle decorative celebration dots */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {CONFETTI_DOTS.map((dot, idx) => (
              <span
                key={idx}
                className="animate-confetti-dot absolute w-2.5 h-2.5 rounded-full opacity-75"
                style={{
                  left: dot.left,
                  top: dot.top,
                  backgroundColor: dot.bg,
                  animationDelay: dot.delay,
                }}
              />
            ))}
          </div>

          <div className="relative z-10 space-y-3">
            <div className="animate-celebrate-pop w-20 h-20 rounded-full bg-[#E7F7F2] border-4 border-[#B6E6D6] flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 className="w-10 h-10 text-[#0F8A65]" />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E7F7F2] border border-[#B6E6D6] text-[#0F8A65] text-xs font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Order Status: CONFIRMED
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1C1C1E] text-white text-xs font-bold">
                <Lock className="w-3 h-3 text-[#FC8019]" />
                Edit Status: LOCKED
              </span>
            </div>

            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#1C1C1E] tracking-tight">
              Your Order Is Placed!
            </h1>
            <p className="text-sm sm:text-base text-[#4B5563] max-w-xl mx-auto">
              Your group order has been successfully confirmed in ComboCrew. Thank you for choosing ComboCrew!
            </p>
            <p className="text-xs text-[#6B7280] bg-[#FFF7EE] border border-[#F0E4D7] rounded-xl px-3.5 py-2 inline-block">
              Confirmed in ComboCrew only — no live Swiggy, restaurant dispatch, or payment submission has been performed.
            </p>
          </div>
        </section>

        {/* Key Order Metadata Grid */}
        <section className="bg-white rounded-3xl p-6 sm:p-7 border border-[#EFE6DC] shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F2EAE1]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Unique Order ID
              </p>
              <p className="font-display font-extrabold text-xl text-[#FC8019] flex items-center gap-1.5 tabular-nums mt-0.5">
                <Hash className="w-4 h-4" />
                <span>{confirmedOrder.orderId}</span>
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Confirmed Date &amp; Time
              </p>
              <p className="text-xs sm:text-sm font-semibold text-[#1C1C1E] flex items-center sm:justify-end gap-1.5 mt-0.5 tabular-nums">
                <CalendarClock className="w-4 h-4 text-[#0F8A65]" />
                <span>{formatDateTime(confirmedOrder.confirmedAt)}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div className="rounded-2xl p-4 bg-[#FFFBF7] border border-[#EFE6DC]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Group Name
              </p>
              <p className="font-display font-bold text-base text-[#1C1C1E] mt-1">
                {confirmedOrder.groupName}
              </p>
              {confirmedOrder.groupCode && (
                <p className="text-[11px] text-[#6B7280] mt-0.5">
                  Code: {confirmedOrder.groupCode}
                </p>
              )}
            </div>

            <div className="rounded-2xl p-4 bg-[#FFFBF7] border border-[#EFE6DC]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Restaurant
              </p>
              <p className="font-display font-bold text-base text-[#C85600] flex items-center gap-1.5 mt-1">
                <Store className="w-4 h-4 shrink-0" />
                <span className="truncate">{cleanRestaurantName}</span>
              </p>
              <p className="text-[11px] text-[#6B7280] mt-0.5">
                {confirmedOrder.completeComboName || 'Complete Group Combo'}
              </p>
            </div>

            <div className="rounded-2xl p-4 bg-[#FFFBF7] border border-[#EFE6DC]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Meal Type &amp; Members
              </p>
              <p className="font-display font-bold text-base text-[#1C1C1E] flex items-center gap-1.5 mt-1">
                <Users className="w-4 h-4 text-[#FC8019]" />
                <span>
                  {confirmedOrder.mealType} · {totalMembers} Members
                </span>
              </p>
              <p className="text-[11px] font-semibold mt-0.5 tabular-nums">
                <span className="text-[#0F8A65]">{vegCount} Veg</span>
                <span className="text-gray-300 mx-1.5">•</span>
                <span className="text-[#D9381E]">{nonVegCount} Non-Veg</span>
              </p>
            </div>
          </div>
        </section>

        {/* Confirmed Food Items Breakdown */}
        <section className="bg-white rounded-3xl p-6 sm:p-7 border border-[#EFE6DC] shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F2EAE1]">
            <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#1C1C1E]">
              Confirmed Food Items
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 text-[11px] font-bold">
              <Lock className="w-3 h-3" />
              Locked Snapshot
            </span>
          </div>

          <div className="space-y-4">
            {groupedItems.veg.length > 0 && (
              <div className="rounded-2xl p-4 bg-[#F5FCF8] border border-[#CBE8DA] space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-display font-bold text-sm text-[#0F8A65]">
                    Vegetarian Items ({vegCount} Members)
                  </p>
                  <span className="font-display font-bold text-sm text-[#0F8A65] tabular-nums">
                    {formatINR(confirmedOrder.vegSubtotal)}
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs sm:text-sm">
                  {groupedItems.veg.map((item) => (
                    <li
                      key={`veg-${item.menuItemId}-${item.role}`}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2 text-[#1C1C1E]">
                        <DietaryIcon type="veg" />
                        <span>
                          <strong className="tabular-nums text-[#0F8A65]">
                            {item.quantity}×
                          </strong>{' '}
                          {item.itemName}
                        </span>
                      </span>
                      <span className="font-semibold text-[#1C1C1E] tabular-nums">
                        {formatINR(item.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {groupedItems.nonVeg.length > 0 && (
              <div className="rounded-2xl p-4 bg-[#FFF7F5] border border-[#F3CBC0] space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-display font-bold text-sm text-[#D9381E]">
                    Non-Vegetarian Items ({nonVegCount} Members)
                  </p>
                  <span className="font-display font-bold text-sm text-[#D9381E] tabular-nums">
                    {formatINR(confirmedOrder.nonVegSubtotal)}
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs sm:text-sm">
                  {groupedItems.nonVeg.map((item) => (
                    <li
                      key={`nv-${item.menuItemId}-${item.role}`}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2 text-[#1C1C1E]">
                        <DietaryIcon type="non-veg" />
                        <span>
                          <strong className="tabular-nums text-[#D9381E]">
                            {item.quantity}×
                          </strong>{' '}
                          {item.itemName}
                        </span>
                      </span>
                      <span className="font-semibold text-[#1C1C1E] tabular-nums">
                        {formatINR(item.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Per-Member Locked Allocation Summary */}
          {memberPlatters.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Member Allocations ({memberPlatters.length})
              </p>
              <div className="divide-y divide-[#F2EAE1] border border-[#EFE6DC] rounded-2xl overflow-hidden">
                {memberPlatters.map((p) => (
                  <div
                    key={p.memberId}
                    className="p-3.5 bg-white flex flex-wrap items-start justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <DietaryBadge
                          type={p.dietaryPreference === 'Non-Veg' ? 'non-veg' : 'veg'}
                          short
                        />
                        <span className="font-display font-bold text-[#1C1C1E]">
                          {p.memberName}
                        </span>
                      </div>
                      <p className="text-[#4B5563]">
                        {[...(p.mainItems || []), ...(p.sideItems || []), ...(p.extraItems || [])]
                          .map((i) => `${i.quantity}× ${i.itemName}`)
                          .join(', ')}
                      </p>
                    </div>
                    <span className="font-display font-extrabold text-[#1C1C1E] tabular-nums">
                      {formatINR(p.platterTotal)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Final Price Summary */}
          <div className="rounded-2xl p-5 bg-[#1C1C1E] text-white space-y-2 tabular-nums">
            <div className="flex justify-between text-xs text-gray-300">
              <span>Average Per Person ({totalMembers} Members)</span>
              <span className="font-bold text-white">{formatINR(pricePerPerson)}</span>
            </div>
            {confirmedOrder.groupBudget > 0 && (
              <div className="flex justify-between text-xs text-gray-300">
                <span>Selected Group Budget</span>
                <span
                  className={
                    confirmedOrder.withinBudget
                      ? 'font-bold text-[#6EE7B7]'
                      : 'font-bold text-[#FCA5A5]'
                  }
                >
                  {formatINR(confirmedOrder.groupBudget)}{' '}
                  {confirmedOrder.withinBudget
                    ? '(Within Budget)'
                    : `(Over by ${formatINR(confirmedOrder.overBudgetBy)})`}
                </span>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-2 pt-3 border-t border-white/15">
              <span className="text-xs uppercase tracking-wider font-bold text-gray-300">
                Final Confirmed Total
              </span>
              <span className="font-display font-extrabold text-3xl text-[#FC8019]">
                {formatINR(finalTotal)}
              </span>
            </div>
          </div>
        </section>

        {/* Actions (only safe non-mutating actions — zero edit/customize/confirm buttons!) */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-white border border-[#E5D8CA] hover:border-[#FC8019] text-[#1C1C1E] font-display font-bold text-sm text-center transition-colors"
          >
            Back to Home
          </Link>
          <button
            type="button"
            onClick={handleStartNewGroup}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] text-white font-display font-bold text-sm shadow-lg shadow-[#FC8019]/25 cursor-pointer transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Start a New Group</span>
          </button>
        </div>
      </div>
    </div>
  );
}
