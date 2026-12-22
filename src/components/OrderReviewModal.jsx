import { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  Store,
  Users,
  X,
} from 'lucide-react';
import DietaryBadge, { DietaryIcon } from './DietaryBadge';

function toIconType(dietaryType) {
  if (dietaryType === 'Non-Veg') return 'non-veg';
  if (dietaryType === 'Vegan' || dietaryType === 'Veg') return 'veg';
  return 'flexible';
}

export default function OrderReviewModal({
  isOpen,
  onClose,
  groupCode,
  groupConfig,
  selectedCombo,
  selectedRestaurant,
  liveTotals,
}) {
  const { memberEntries, totalPrice, perPersonAvg, isOverBudget, budgetDiff } =
    liveTotals;

  const aggregatedItems = useMemo(() => {
    const map = new Map();
    memberEntries.forEach(({ dish }) => {
      if (!dish || !dish.itemName) return;
      const key = dish.menuItemId ? String(dish.menuItemId) : dish.itemName;
      if (!map.has(key)) {
        map.set(key, {
          key,
          itemName: dish.itemName,
          dietaryType: dish.dietaryType,
          unitPrice: dish.unitPrice || 0,
          quantity: 0,
          subtotal: 0,
        });
      }
      const entry = map.get(key);
      entry.quantity += 1;
      entry.subtotal = Math.round(entry.quantity * entry.unitPrice * 100) / 100;
    });
    return Array.from(map.values());
  }, [memberEntries]);

  if (!isOpen) return null;

  const remainingBudget =
    Math.round((Number(groupConfig.totalBudget || 0) - totalPrice) * 100) / 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-[#EFE6DC] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-[#1C1C1E] to-[#2D2D32] text-white flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FC8019]/20 text-[#FC8019] text-[11px] font-bold">
                <FlaskConical className="w-3 h-3" />
                Demo Order • Ready for Review
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-gray-200 text-[11px] font-semibold">
                No Real Order Placed
              </span>
            </div>
            <h3 className="font-display font-extrabold text-xl">
              {groupConfig.groupName}{' '}
              {groupCode && (
                <span className="text-sm font-semibold text-[#FC8019]">
                  ({groupCode})
                </span>
              )}
            </h3>
            <p className="text-xs text-gray-300 mt-1 flex items-center gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <Store className="w-3.5 h-3.5 text-[#FC8019]" />
                {selectedRestaurant?.restaurantName || 'No restaurant selected'}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-[#FC8019]" />
                {memberEntries.length} Members
              </span>
              {selectedCombo?.comboName && (
                <>
                  <span>•</span>
                  <span>{selectedCombo.comboName}</span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Close order review"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* 1. Aggregated Kitchen Order Items & Quantities */}
          <div className="rounded-2xl p-4 bg-[#FFF7EE] border border-[#F0E4D7] space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-sm text-[#1C1C1E] flex items-center gap-1.5">
                <ClipboardList className="w-4 h-4 text-[#FC8019]" />
                Final Food Items &amp; Quantities ({aggregatedItems.length} dishes)
              </h4>
              <span className="text-[11px] font-bold text-[#0F8A65] bg-[#E7F7F2] px-2.5 py-0.5 rounded-full">
                Status: Ready for review
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {aggregatedItems.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#EFE6DC] text-xs"
                >
                  <span className="flex items-center gap-1.5 font-semibold text-[#1C1C1E] truncate">
                    <DietaryIcon type={toIconType(item.dietaryType)} />
                    <span className="truncate">
                      <strong className="tabular-nums">{item.quantity}×</strong>{' '}
                      {item.itemName}
                    </span>
                  </span>
                  <span className="font-bold text-[#1C1C1E] tabular-nums shrink-0">
                    ₹{item.subtotal}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Individual Member Selections & Costs */}
          <div className="space-y-2">
            <h4 className="font-display font-bold text-sm text-[#1C1C1E]">
              Individual Member Selections &amp; Costs
            </h4>
            <div className="space-y-2">
              {memberEntries.map(({ member, dish, price }) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#FFFBF7] border border-[#EFE6DC]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-bold text-sm text-[#1C1C1E]">
                        {member.name}
                      </span>
                      <DietaryBadge type={member.dietary} short />
                      <span className="text-[11px] text-gray-500">
                        ({member.spice})
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5 truncate">
                      {dish ? dish.itemName : 'No dish assigned yet'}
                    </p>
                    {dish?.allergenWarning && (
                      <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
                        {dish.allergenWarning}
                      </p>
                    )}
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <p className="font-display font-bold text-sm text-[#1C1C1E]">
                      ₹{price}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      Target: ₹{member.budget}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Financial Summary */}
          <div className="rounded-2xl p-4 bg-[#FFF7EE] border border-[#F0E4D7] space-y-2 tabular-nums">
            <div className="flex justify-between text-sm text-gray-600">
              <span>Group Budget</span>
              <span className="font-semibold text-[#1C1C1E]">
                ₹{Number(groupConfig.totalBudget || 0).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between text-sm text-gray-600">
              <span>Per-Person Average</span>
              <span className="font-semibold text-[#1C1C1E]">₹{perPersonAvg}</span>
            </div>
            <div className="flex justify-between text-sm text-gray-600">
              <span>Remaining Group Budget</span>
              <span
                className={`font-bold ${
                  isOverBudget ? 'text-[#D9381E]' : 'text-[#0F8A65]'
                }`}
              >
                {isOverBudget
                  ? `-₹${Math.abs(remainingBudget).toLocaleString('en-IN')} (Over budget)`
                  : `₹${remainingBudget.toLocaleString('en-IN')} remaining`}
              </span>
            </div>
            <div className="pt-2 border-t border-[#E6D5C3] flex justify-between items-center">
              <span className="font-display font-bold text-base text-[#1C1C1E]">
                Total Group Cost
              </span>
              <span
                className={`font-display font-extrabold text-2xl ${
                  isOverBudget ? 'text-[#D9381E]' : 'text-[#0F8A65]'
                }`}
              >
                ₹{totalPrice.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {isOverBudget ? (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                This combo exceeds your group budget by{' '}
                <strong>₹{budgetDiff}</strong>. Close this review and replace a
                dish to bring the total under ₹
                {groupConfig.totalBudget.toLocaleString('en-IN')}.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#E7F7F2] border border-[#B6E6D6] text-xs text-[#0F8A65]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Ready for review! All {memberEntries.length} dietary preferences are
                respected and your single-restaurant demo order fits within ₹
                {Number(groupConfig.totalBudget || 0).toLocaleString('en-IN')}.
              </span>
            </div>
          )}

          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium text-center">
            Demo Order Notice: This summary is for hackathon/prototype review only.
            No real Swiggy order, delivery dispatch, or payment has been processed.
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-6 py-4 bg-white border-t border-[#EFE6DC] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-full border border-[#E5D8CA] text-sm font-semibold text-[#1C1C1E] hover:bg-[#FFF7EE] transition-colors cursor-pointer"
          >
            Back to Customize
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] text-white text-sm font-bold shadow-md shadow-[#FC8019]/25 transition-all cursor-pointer"
          >
            Close Review
          </button>
        </div>
      </div>
    </div>
  );
}
