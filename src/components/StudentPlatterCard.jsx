import {
  AlertTriangle,
  Plus,
  Minus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import DietaryBadge, { DietaryIcon } from './DietaryBadge';
import DishVisual from './DishVisual';
import { isVegDish } from '../utils/comboEngine';

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

function PriceDiffPill({ diff }) {
  if (!diff) return null;
  if (diff > 0) {
    return (
      <span className="px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-[10px] font-bold tabular-nums">
        +{formatINR(diff)}
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full bg-[#E7F7F2] text-[#0F8A65] text-[10px] font-bold tabular-nums">
      −{formatINR(Math.abs(diff))}
    </span>
  );
}

function QtyStepper({ qty, itemName, onDec, onInc, disableDec = false, compact = false }) {
  return (
    <div className="inline-flex items-center gap-1 bg-white border border-[#E5D8CA] rounded-full p-0.5 shadow-sm">
      <button
        type="button"
        onClick={onDec}
        disabled={disableDec}
        aria-label={`Decrease quantity of ${itemName}`}
        className={`${
          compact ? 'w-6 h-6' : 'w-7 h-7'
        } rounded-full hover:bg-[#FFF3E8] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer`}
      >
        <Minus className={compact ? 'w-3 h-3 text-[#1C1C1E]' : 'w-3.5 h-3.5 text-[#1C1C1E]'} />
      </button>
      <span
        className={`${
          compact ? 'w-5 text-xs' : 'w-6 text-sm'
        } text-center font-display font-bold text-[#1C1C1E] tabular-nums`}
      >
        {qty}
      </span>
      <button
        type="button"
        onClick={onInc}
        aria-label={`Increase quantity of ${itemName}`}
        className={`${
          compact ? 'w-6 h-6' : 'w-7 h-7'
        } rounded-full hover:bg-[#FFF3E8] flex items-center justify-center transition-colors cursor-pointer`}
      >
        <Plus className={compact ? 'w-3 h-3 text-[#1C1C1E]' : 'w-3.5 h-3.5 text-[#1C1C1E]'} />
      </button>
    </div>
  );
}

export default function StudentPlatterCard({
  platter,
  index,
  onQtyChange,
  onRemove,
  onReplace,
  onQuickAdd,
}) {
  const isNonVeg =
    platter.dietaryPreference === 'Non-Veg' || platter.dietary === 'non-veg';
  const mainItems = platter.mainItems || [];
  const sideItems = platter.sideItems || [];
  const extraItems = platter.extraItems || [];
  const allergies = platter.allergies || [];
  const excluded = platter.excludedIngredients || [];
  const platterTotal = Math.round(
    [...mainItems, ...sideItems, ...extraItems].reduce(
      (sum, i) => sum + Number(i.unitPrice) * Number(i.quantity),
      0
    ) * 100
  ) / 100;
  const targetBudget = Number(platter.individualBudget || 0);
  const overMemberBudget = targetBudget > 0 && platterTotal > targetBudget;

  return (
    <article
      className={`rounded-3xl bg-white border overflow-hidden shadow-sm transition-all ${
        isNonVeg ? 'border-[#F3D5CC]' : 'border-[#CBE8DA]'
      }`}
    >
      {/* Card Header */}
      <div
        className={`px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b ${
          isNonVeg
            ? 'bg-gradient-to-r from-[#FFF6F3] to-[#FFFBF7] border-[#F5DCD4]'
            : 'bg-gradient-to-r from-[#F3FCF8] to-[#FFFBF7] border-[#D5EDE1]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center font-display font-extrabold text-sm shrink-0 shadow-sm ${
              isNonVeg
                ? 'bg-[#D9381E] text-white'
                : 'bg-[#0F8A65] text-white'
            }`}
          >
            {String(platter.memberName || `S${index + 1}`).charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#1C1C1E]">
                {platter.memberName}
              </h3>
              <DietaryBadge type={isNonVeg ? 'non-veg' : 'veg'} short />
              {(allergies.length > 0 || excluded.length > 0) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-semibold">
                  <ShieldAlert className="w-3 h-3 shrink-0" />
                  {[
                    ...allergies.map((a) => `Allergy: ${a}`),
                    ...excluded.map((e) => `No ${e}`),
                  ].join(' · ')}
                </span>
              )}
            </div>
            {targetBudget > 0 && (
              <p className="text-[11px] text-[#6B7280] tabular-nums">
                Target allocation: <strong className="text-[#1C1C1E]">{formatINR(targetBudget)}</strong>
                {overMemberBudget && (
                  <span className="ml-2 text-[#B91C1C] font-semibold">
                    (over by {formatINR(platterTotal - targetBudget)})
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right tabular-nums">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
              Platter Total
            </p>
            <p
              className={`font-display font-extrabold text-xl leading-none mt-0.5 ${
                overMemberBudget ? 'text-[#B91C1C]' : 'text-[#1C1C1E]'
              }`}
            >
              {formatINR(platterTotal)}
            </p>
          </div>
        </div>
      </div>

      {/* Banana-Leaf Inspired Platter Visual Canvas */}
      <div className="p-4 sm:p-6">
        <div
          className={`relative rounded-[28px] p-4 sm:p-5 border-2 border-dashed space-y-5 ${
            isNonVeg
              ? 'bg-gradient-to-br from-[#FFF9F6] via-[#FFFBF7] to-[#FEF1EC] border-[#EAC6BA]'
              : 'bg-gradient-to-br from-[#F2FBF6] via-[#FFFBF7] to-[#EEF9F3] border-[#B6DEC9]'
          }`}
        >
          {/* Decorative label inside platter edge */}
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-widest">
            <span className={isNonVeg ? 'text-[#C2410C]/80' : 'text-[#0F8A65]/80'}>
              {platter.memberName}&apos;s Tamil Nadu Platter
            </span>
            <button
              type="button"
              onClick={() => onQuickAdd(platter.memberId)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#E5D8CA] hover:border-[#FC8019] text-[#C85600] text-[10px] font-bold tracking-normal normal-case cursor-pointer transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span>Add item</span>
            </button>
          </div>

          {/* Centrepiece Main Dish(es) */}
          <div className="space-y-3">
            {mainItems.length === 0 ? (
              <div className="rounded-2xl p-5 bg-white/80 border border-[#EFE6DC] text-center space-y-2">
                <p className="text-xs text-[#6B7280]">No main dish on this platter yet.</p>
                <button
                  type="button"
                  onClick={() => onQuickAdd(platter.memberId, 'Main Dish')}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#FC8019] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Main Dish
                </button>
              </div>
            ) : (
              mainItems.map((item) => {
                const lineTotal = Math.round(Number(item.unitPrice) * Number(item.quantity) * 100) / 100;
                return (
                  <div
                    key={`${item.menuItemId}-main-${item.replacedAt || 0}`}
                    className="animate-platter-pop rounded-2xl bg-white border border-[#EFE6DC] shadow-md p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-4 ring-1 ring-[#FC8019]/10"
                  >
                    {/* Centrepiece Dish Visual */}
                    <div className="w-full sm:w-28 aspect-[4/3] sm:aspect-square shrink-0">
                      <DishVisual
                        item={item}
                        role="Main Dish"
                        className="w-full h-full"
                        rounded="rounded-2xl"
                        showLabel={false}
                      />
                    </div>

                    {/* Dish Details */}
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full bg-[#FFF3E8] text-[#C85600] text-[10px] font-bold uppercase tracking-wider">
                              Centrepiece Main
                            </span>
                            {item.isReplaced && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#4338CA] text-[10px] font-bold">
                                <Sparkles className="w-2.5 h-2.5" /> Replaced
                              </span>
                            )}
                            {item.isAdded && (
                              <span className="px-2 py-0.5 rounded-full bg-[#E7F7F2] text-[#0F8A65] text-[10px] font-bold">
                                Added
                              </span>
                            )}
                            <PriceDiffPill diff={item.priceDiff} />
                          </div>

                          <h4 className="font-display font-extrabold text-base sm:text-lg text-[#1C1C1E] flex items-center gap-2">
                            <DietaryIcon type={isVegDish(item) ? 'veg' : 'non-veg'} size="sm" />
                            <span>{item.itemName}</span>
                          </h4>
                        </div>
                      </div>

                      <p className="text-xs text-[#6B7280] tabular-nums">
                        {formatINR(item.unitPrice)} × {item.quantity} ={' '}
                        <strong className="text-[#1C1C1E]">{formatINR(lineTotal)}</strong>
                        {item.isReplaced && item.originalItemName && (
                          <span className="ml-2 text-[#9A4200]">
                            (was {item.originalItemName} · {formatINR(item.originalUnitPrice)})
                          </span>
                        )}
                      </p>

                      {item.allergenWarning && (
                        <p className="text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{item.allergenWarning}</span>
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onReplace(platter, 'mainItems', item)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FFF7EE] border border-[#F0D9C0] hover:border-[#FC8019] text-[11px] font-bold text-[#C85600] transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Replace</span>
                          </button>

                          {mainItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                onRemove(platter.memberId, 'mainItems', item.menuItemId, item.role)
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#E5D8CA] hover:border-[#E11D48] text-[11px] font-bold text-[#6B7280] hover:text-[#D9381E] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <QtyStepper
                            qty={item.quantity}
                            itemName={item.itemName}
                            disableDec={item.quantity <= 1 && mainItems.length <= 1}
                            onDec={() =>
                              onQtyChange(platter.memberId, 'mainItems', item.menuItemId, item.role, -1)
                            }
                            onInc={() =>
                              onQtyChange(platter.memberId, 'mainItems', item.menuItemId, item.role, 1)
                            }
                          />
                          <span className="font-display font-extrabold text-base text-[#1C1C1E] tabular-nums min-w-[54px] text-right">
                            {formatINR(lineTotal)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Surrounding Side Dishes & Extra Pods */}
          {(sideItems.length > 0 || extraItems.length > 0) && (
            <div className="space-y-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                Side Dishes &amp; Additions on This Platter
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  ...sideItems.map((i) => ({ ...i, _section: 'sideItems' })),
                  ...extraItems.map((i) => ({ ...i, _section: 'extraItems' })),
                ].map((item) => {
                  const lineTotal =
                    Math.round(Number(item.unitPrice) * Number(item.quantity) * 100) / 100;
                  const isSide = item._section === 'sideItems';
                  return (
                    <div
                      key={`${item._section}-${item.menuItemId}-${item.replacedAt || item.addedAt || 0}`}
                      className="animate-platter-pop rounded-2xl bg-white border border-[#EFE6DC] p-3 shadow-sm flex flex-col justify-between gap-2.5 hover:border-[#FC8019]/40 transition-colors"
                    >
                      <div className="flex items-start gap-2.5">
                        <DishVisual
                          item={item}
                          role={item.role}
                          compact
                          showLabel={false}
                          className="w-12 h-12 shrink-0"
                          rounded="rounded-xl"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <DietaryIcon type={isVegDish(item) ? 'veg' : 'non-veg'} />
                            <h5 className="font-display font-bold text-xs sm:text-sm text-[#1C1C1E] truncate">
                              {item.itemName}
                            </h5>
                          </div>
                          <p className="text-[11px] text-[#6B7280] tabular-nums mt-0.5">
                            {formatINR(item.unitPrice)} × {item.quantity} ={' '}
                            <strong className="text-[#1C1C1E]">{formatINR(lineTotal)}</strong>
                          </p>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <span className="px-1.5 py-0.5 rounded bg-[#FFFBF7] border border-[#EFE6DC] text-[9px] font-bold text-[#6B7280]">
                              {item.role}
                            </span>
                            {item.isReplaced && (
                              <span className="px-1.5 py-0.5 rounded bg-[#EEF2FF] text-[#4338CA] text-[9px] font-bold">
                                Replaced
                              </span>
                            )}
                            {item.isAdded && (
                              <span className="px-1.5 py-0.5 rounded bg-[#E7F7F2] text-[#0F8A65] text-[9px] font-bold">
                                Extra
                              </span>
                            )}
                            <PriceDiffPill diff={item.priceDiff} />
                          </div>
                        </div>
                      </div>

                      {item.allergenWarning && (
                        <p className="text-[10px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{item.allergenWarning}</span>
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F4ECE2]">
                        <div className="flex items-center gap-1.5">
                          {isSide && (
                            <button
                              type="button"
                              onClick={() => onReplace(platter, 'sideItems', item)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#FFF7EE] hover:bg-[#FCE5CE] text-[#C85600] text-[10px] font-bold cursor-pointer transition-colors"
                              title={`Replace ${item.itemName}`}
                            >
                              <RefreshCw className="w-2.5 h-2.5" />
                              Swap
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onRemove(platter.memberId, item._section, item.menuItemId, item.role)
                            }
                            className="inline-flex items-center justify-center w-6 h-6 rounded-full hover:bg-[#FEF2F2] text-[#9CA3AF] hover:text-[#D9381E] cursor-pointer transition-colors"
                            aria-label={`Remove ${item.itemName}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        <QtyStepper
                          compact
                          qty={item.quantity}
                          itemName={item.itemName}
                          onDec={() =>
                            onQtyChange(platter.memberId, item._section, item.menuItemId, item.role, -1)
                          }
                          onInc={() =>
                            onQtyChange(platter.memberId, item._section, item.menuItemId, item.role, 1)
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
