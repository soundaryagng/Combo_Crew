import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Layers,
  Loader2,
  MapPin,
  Moon,
  Scale,
  Sparkles,
  Store,
  Sun,
  Sunrise,
  Users,
  Wallet,
} from 'lucide-react';
import { useCombo } from '../context/ComboContext';
import { DietaryIcon } from '../components/DietaryBadge';
import DishVisual from '../components/DishVisual';
import {
  normalizeBudgetLevel,
  normalizeMealType,
} from '../utils/budgetAllocation';
import {
  enrichCompleteGroupComboImages,
  generateCompleteGroupCombos,
  isVegDish,
} from '../utils/comboEngine';
import { recommendationService } from '../services/recommendationService';

const CATEGORY_META = {
  'Budget Saver': {
    badge: 'bg-[#E7F7F2] text-[#0F8A65] border-[#B6E6D6]',
    accent: 'from-[#0F8A65] to-[#0B6F51]',
    icon: Wallet,
  },
  'Traditional Tamil Feast': {
    badge: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
    accent: 'from-[#D97706] to-[#B45309]',
    icon: Award,
  },
  'Balanced Group Combo': {
    badge: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]',
    accent: 'from-[#4F46E5] to-[#3730A3]',
    icon: Scale,
  },
  'Variety Group Combo': {
    badge: 'bg-[#FFF3E8] text-[#C85600] border-[#FC8019]/35',
    accent: 'from-[#FC8019] to-[#E85D04]',
    icon: Layers,
  },
  'Premium Group Combo': {
    badge: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
    accent: 'from-[#7C3AED] to-[#5B21B6]',
    icon: Crown,
  },
};

const MEAL_ICONS = {
  Breakfast: Sunrise,
  Lunch: Sun,
  Dinner: Moon,
};

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

function PlatterSectionBox({ section, isVeg }) {
  if (!section) return null;
  const mainDishes = section.mainDishes || [];
  const sideDishes = section.sideDishes || [];

  return (
    <div
      className={`rounded-2xl p-4 sm:p-5 border flex flex-col gap-3.5 ${
        isVeg
          ? 'bg-[#F5FCF8] border-[#CBE8DA]'
          : 'bg-[#FFF7F5] border-[#F3CBC0]'
      }`}
    >
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-black/5">
        <div className="flex items-center gap-2 min-w-0">
          <DietaryIcon type={isVeg ? 'veg' : 'non-veg'} size="md" />
          <div className="min-w-0">
            <h4
              className={`font-display font-extrabold text-sm leading-tight truncate ${
                isVeg ? 'text-[#0F8A65]' : 'text-[#D9381E]'
              }`}
            >
              {isVeg ? 'Vegetarian Platter' : 'Non-Vegetarian Platter'}
            </h4>
            <p className="text-[11px] font-semibold text-[#6B7280] tabular-nums">
              For {section.memberCount} {section.memberCount === 1 ? 'member' : 'members'}
            </p>
          </div>
        </div>
        <span
          className={`font-display font-extrabold text-sm sm:text-base tabular-nums shrink-0 ${
            isVeg ? 'text-[#0F8A65]' : 'text-[#D9381E]'
          }`}
        >
          {formatINR(section.subtotal)}
        </span>
      </div>

      {/* Actual Dish Visuals Strip (strictly dish-specific images or clean icons) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {mainDishes.slice(0, 3).map((dish) => (
          <div
            key={`${dish.menuItemId}-visual`}
            className="rounded-xl bg-white border border-black/5 p-1.5 flex flex-col gap-1.5 shadow-sm"
          >
            <DishVisual
              item={dish}
              role="Main Dish"
              compact
              showLabel={false}
              className="w-full aspect-[16/10]"
              rounded="rounded-lg"
            />
            <p className="text-[10px] font-bold text-[#1C1C1E] leading-tight line-clamp-1 px-0.5">
              {dish.quantity}× {dish.itemName}
            </p>
          </div>
        ))}
      </div>

      {/* Main Dishes Itemized List */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280] flex items-center justify-between">
          <span>Main Dishes</span>
          <span>Price</span>
        </p>
        <ul className="space-y-1.5">
          {mainDishes.map((item) => (
            <li
              key={`${item.menuItemId}-main`}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="flex items-center gap-1.5 text-[#1C1C1E] font-medium min-w-0">
                <DietaryIcon type={isVegDish(item) ? 'veg' : 'non-veg'} />
                <span className="truncate">
                  <strong
                    className={`tabular-nums ${
                      isVeg ? 'text-[#0F8A65]' : 'text-[#D9381E]'
                    }`}
                  >
                    {item.quantity}×
                  </strong>{' '}
                  {item.itemName}
                </span>
              </span>
              <span className="font-semibold text-[#1C1C1E] tabular-nums shrink-0">
                {formatINR(item.unitPrice)}
                {item.quantity > 1 && (
                  <span className="text-[10px] text-[#6B7280] ml-1">
                    ({formatINR(item.subtotal)})
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Side Dishes & Accompaniments */}
      {sideDishes.length > 0 && (
        <div className="pt-2.5 border-t border-black/5 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
            Sides &amp; Accompaniments
          </p>
          <ul className="space-y-1.5">
            {sideDishes.map((item) => (
              <li
                key={`${item.menuItemId}-side`}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-1.5 text-[#374151] font-medium min-w-0">
                  <DietaryIcon type={isVegDish(item) ? 'veg' : 'non-veg'} />
                  <span className="truncate">
                    <strong className="tabular-nums text-[#6B7280]">
                      {item.quantity}×
                    </strong>{' '}
                    {item.itemName}
                  </span>
                </span>
                <span className="font-semibold text-[#374151] tabular-nums shrink-0">
                  {formatINR(item.unitPrice)}
                  {item.quantity > 1 && (
                    <span className="text-[10px] text-[#6B7280] ml-1">
                      ({formatINR(item.subtotal)})
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function CompleteGroupComboCard({ combo, isSelected, onChoose, choosing }) {
  const meta = CATEGORY_META[combo.categoryTag] || CATEGORY_META['Balanced Group Combo'];
  const TagIcon = meta.icon;
  const hasVeg = Boolean(combo.vegSection) && combo.vegCount > 0;
  const hasNonVeg = Boolean(combo.nonVegSection) && combo.nonVegCount > 0;
  const isMixed = hasVeg && hasNonVeg;
  const cleanRestName = String(combo.restaurantName || '').replace(/\s*\(Sample\)\s*/i, '');

  return (
    <article
      className={`bg-white rounded-3xl overflow-hidden border transition-all duration-200 ${
        isSelected
          ? 'border-[#FC8019] ring-2 ring-[#FC8019]/25 shadow-xl shadow-[#FC8019]/10'
          : 'border-[#EFE6DC] shadow-sm hover:shadow-lg hover:border-[#FC8019]/50'
      }`}
    >
      {/* Top Tier Accent */}
      <div className={`h-1.5 w-full bg-gradient-to-r ${meta.accent}`} />

      <div className="p-5 sm:p-6 space-y-5">
        {/* Combo Header */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${meta.badge}`}
              >
                <TagIcon className="w-3.5 h-3.5 shrink-0" />
                {combo.categoryTag}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FFF7EE] border border-[#F0E4D7] text-[#6B7280]">
                {combo.mealType}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  combo.withinBudget
                    ? 'bg-[#E7F7F2] text-[#0F8A65]'
                    : 'bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {combo.withinBudget ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    Within Budget
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3 h-3" />
                    Over Budget (+{formatINR(combo.overBudgetBy)})
                  </>
                )}
              </span>
            </div>

            <div>
              <h3 className="font-display font-extrabold text-xl sm:text-2xl text-[#1C1C1E] tracking-tight">
                {combo.comboName}
              </h3>
              <p className="text-xs sm:text-sm text-[#6B7280] mt-0.5">
                {combo.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-[#C85600]">
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span>{cleanRestName}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#1C1C1E] tabular-nums">
                <Users className="w-3.5 h-3.5 text-[#FC8019] shrink-0" />
                <span>
                  Serves {combo.totalMembers} Members (
                  {[
                    combo.vegCount > 0 ? `${combo.vegCount} Veg` : null,
                    combo.nonVegCount > 0 ? `${combo.nonVegCount} Non-Veg` : null,
                  ]
                    .filter(Boolean)
                    .join(' + ')}
                  )
                </span>
              </span>
            </div>
          </div>

          {/* Quick Price Badge */}
          <div className="md:text-right shrink-0 tabular-nums bg-[#FFFBF7] md:bg-transparent p-3 md:p-0 rounded-2xl border md:border-0 border-[#EFE6DC]">
            <p className="text-[11px] uppercase tracking-wider font-bold text-[#6B7280]">
              Complete Group Total
            </p>
            <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#1C1C1E] leading-tight">
              {formatINR(combo.totalPrice)}
            </p>
            <p className="text-xs text-[#6B7280] mt-0.5">
              <strong className="text-[#1C1C1E]">{formatINR(combo.pricePerPerson)}</strong> / person avg
            </p>
          </div>
        </div>

        {/* Platter Sections (Veg & Non-Veg together inside the SAME card!) */}
        <div
          className={`grid grid-cols-1 gap-4 ${
            isMixed ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
          }`}
        >
          {hasVeg && <PlatterSectionBox section={combo.vegSection} isVeg />}
          {hasNonVeg && (
            <PlatterSectionBox section={combo.nonVegSection} isVeg={false} />
          )}
        </div>

        {/* Recommendation Reason */}
        <p className="text-xs sm:text-sm text-[#4B5563] bg-[#FFFBF7] border border-[#F0E4D7] rounded-2xl px-4 py-3 flex items-start gap-2">
          <Sparkles className="w-4 h-4 text-[#FC8019] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[#1C1C1E]">Why recommended:</strong>{' '}
            {combo.reason}
          </span>
        </p>

        {/* Group Price Summary & Action CTA */}
        <div className="pt-4 border-t border-[#F2EAE1] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm tabular-nums">
            {hasVeg && (
              <div>
                <span className="text-[#6B7280]">Veg Subtotal: </span>
                <strong className="text-[#0F8A65]">{formatINR(combo.vegSubtotal)}</strong>
              </div>
            )}
            {hasNonVeg && (
              <div>
                <span className="text-[#6B7280]">Non-Veg Subtotal: </span>
                <strong className="text-[#D9381E]">{formatINR(combo.nonVegSubtotal)}</strong>
              </div>
            )}
            {Number(combo.additionalSubtotal || 0) > 0 && (
              <div>
                <span className="text-[#6B7280]">Additional: </span>
                <strong className="text-[#1C1C1E]">
                  {formatINR(combo.additionalSubtotal)}
                </strong>
              </div>
            )}
            <div>
              <span className="text-[#6B7280]">Group Budget: </span>
              <strong className="text-[#1C1C1E]">{formatINR(combo.groupBudget)}</strong>
            </div>
            <div
              className={`font-bold ${
                combo.withinBudget ? 'text-[#0F8A65]' : 'text-[#B91C1C]'
              }`}
            >
              {combo.withinBudget
                ? `${formatINR(combo.savingsUnderBudget)} under budget`
                : `Over budget by ${formatINR(combo.overBudgetBy)}`}
            </div>
          </div>

          <button
            type="button"
            disabled={choosing}
            onClick={() => onChoose(combo)}
            className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] disabled:opacity-60 text-white font-display font-bold text-sm shadow-lg shadow-[#FC8019]/25 hover:-translate-y-0.5 transition-all cursor-pointer shrink-0"
          >
            {choosing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Opening Customize...</span>
              </>
            ) : (
              <>
                <span>Choose This Complete Combo</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function ComboDiscoveryPage() {
  const {
    groupId,
    groupConfig,
    members,
    restaurants,
    selectedRestaurantId,
    restaurantMenu,
    workflow,
    loading,
    selectRestaurant,
    selectCompleteGroupCombo,
    persistPlatterToBackend,
    isOrderLocked,
  } = useCombo();
  const navigate = useNavigate();

  const [apiCombos, setApiCombos] = useState(null);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiFallbackReason, setApiFallbackReason] = useState('');
  const [choosingComboId, setChoosingComboId] = useState(null);

  const mealType = normalizeMealType(groupConfig.mealTime || workflow.mealType);
  const budgetLevel = normalizeBudgetLevel(groupConfig.budgetLevel);
  const MealIcon = MEAL_ICONS[mealType] || Sun;

  // Derive Veg & Non-Veg counts strictly from group setup/members
  const counts = useMemo(() => {
    const memberVeg = members.filter(
      (m) => m.dietaryPreference !== 'Non-Veg' && m.dietary !== 'non-veg'
    ).length;
    const memberNonVeg = members.filter(
      (m) => m.dietaryPreference === 'Non-Veg' || m.dietary === 'non-veg'
    ).length;

    const total = Number(groupConfig.memberCount) || memberVeg + memberNonVeg || 0;
    const cfgVeg = Number(groupConfig.vegCount);
    const cfgNonVeg = Number(groupConfig.nonVegCount);

    if (
      Number.isInteger(cfgVeg) &&
      Number.isInteger(cfgNonVeg) &&
      cfgVeg >= 0 &&
      cfgNonVeg >= 0 &&
      cfgVeg + cfgNonVeg === total
    ) {
      return { totalMembers: total, vegCount: cfgVeg, nonVegCount: cfgNonVeg };
    }
    return {
      totalMembers: memberVeg + memberNonVeg,
      vegCount: memberVeg,
      nonVegCount: memberNonVeg,
    };
  }, [groupConfig, members]);

  const groupBudget = Number(groupConfig.totalBudget || 0);

  // Check restaurant compatibility so user can see which kitchens can serve the COMPLETE group combo
  const restaurantCompatibility = useMemo(() => {
    const map = {};
    restaurants.forEach((rest) => {
      const check = generateCompleteGroupCombos({
        restaurant: rest,
        availableMenu: rest.menu || [],
        vegCount: counts.vegCount,
        nonVegCount: counts.nonVegCount,
        mealType,
        budgetLevel,
        totalBudget: groupBudget,
        members,
      });
      map[rest._id] = {
        feasible: check.feasible,
        count: check.combos.length,
        reason: check.reason,
      };
    });
    return map;
  }, [restaurants, counts, mealType, budgetLevel, groupBudget, members]);

  // Smart auto-selection: pick a compatible Tamil Nadu kitchen first
  useEffect(() => {
    if (!selectedRestaurantId && restaurants.length > 0) {
      const compatible = restaurants.filter(
        (r) => restaurantCompatibility[r._id]?.feasible
      );
      const candidates = compatible.length > 0 ? compatible : restaurants;
      const preferred =
        candidates.find(
          (r) =>
            (r.cuisineTypes || []).some((c) => c.toLowerCase().includes('tamil')) ||
            r.restaurantName.toLowerCase().includes('madurai') ||
            r.restaurantName.toLowerCase().includes('chennai')
        ) || candidates[0];
      selectRestaurant(preferred._id);
    }
  }, [selectedRestaurantId, restaurants, restaurantCompatibility, selectRestaurant]);

  const selectedRestaurant = useMemo(
    () => restaurants.find((r) => r._id === selectedRestaurantId) || null,
    [restaurants, selectedRestaurantId]
  );

  // Authoritative backend call for Complete Group Combos when MongoDB group & restaurant exist
  useEffect(() => {
    let active = true;
    if (!selectedRestaurantId || counts.totalMembers < 1) {
      return () => {
        active = false;
      };
    }

    (async () => {
      setApiLoading(true);
      setApiFallbackReason('');
      try {
        const payload = groupId
          ? { groupId, restaurantId: selectedRestaurantId }
          : {
              restaurantId: selectedRestaurantId,
              mealType,
              budgetLevel,
              vegCount: counts.vegCount,
              nonVegCount: counts.nonVegCount,
              totalMembers: counts.totalMembers,
              totalBudget: groupBudget,
            };
        const res = await recommendationService.generateCompleteGroupCombos(payload);
        if (!active) return;
        const enriched = (res.data?.combos || []).map(enrichCompleteGroupComboImages);
        setApiCombos({
          restaurantId: selectedRestaurantId,
          combos: enriched,
          usedAllDayFallback: Boolean(res.data?.diagnostics?.usedAllDayFallback),
          reason: res.data?.diagnostics?.reason || '',
          source: 'backend',
        });
      } catch (err) {
        if (!active) return;
        setApiCombos(null);
        setApiFallbackReason(err.message || '');
      } finally {
        if (active) setApiLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [
    groupId,
    selectedRestaurantId,
    mealType,
    budgetLevel,
    counts.vegCount,
    counts.nonVegCount,
    counts.totalMembers,
    groupBudget,
  ]);

  // Client-side engine using the EXACT fetched real restaurant menu if backend call isn't ready
  const localResult = useMemo(() => {
    const menuItems =
      restaurantMenu.available && restaurantMenu.available.length > 0
        ? restaurantMenu.available
        : selectedRestaurant?.menu || [];
    return generateCompleteGroupCombos({
      restaurant: selectedRestaurant,
      availableMenu: menuItems,
      vegCount: counts.vegCount,
      nonVegCount: counts.nonVegCount,
      mealType,
      budgetLevel,
      totalBudget: groupBudget,
      members,
    });
  }, [
    selectedRestaurant,
    restaurantMenu.available,
    counts.vegCount,
    counts.nonVegCount,
    mealType,
    budgetLevel,
    groupBudget,
    members,
  ]);

  const useBackendResult =
    apiCombos && apiCombos.restaurantId === selectedRestaurantId;
  const completeCombos = useBackendResult ? apiCombos.combos : localResult.combos;
  const usedAllDayFallback = useBackendResult
    ? apiCombos.usedAllDayFallback
    : localResult.usedAllDayFallback;
  const emptyReason = useBackendResult ? apiCombos.reason : localResult.reason;

  const anyCompatibleRestaurant = restaurants.some(
    (r) => restaurantCompatibility[r._id]?.feasible
  );

  const handleChooseCompleteCombo = async (combo) => {
    if (isOrderLocked) return;
    setChoosingComboId(combo.id);
    try {
      const nextWorkflow = selectCompleteGroupCombo(combo);
      if (groupId && nextWorkflow) {
        await persistPlatterToBackend(nextWorkflow);
      }
      navigate('/customize');
    } finally {
      setChoosingComboId(null);
    }
  };

  if (isOrderLocked) {
    return (
      <Navigate
        to="/order-confirmed"
        replace
        state={{ redirectedFromLocked: true }}
      />
    );
  }

  return (
    <div className="bg-[#FFFBF5] min-h-[calc(100vh-140px)] pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-7">
        {/* Header & 3-Step Progress */}
        <header className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[#FC8019]">
                Step 2 of 3 – Smart Combos
              </p>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-1.5 w-4 rounded-full bg-[#FC8019]/50" />
                <span className="h-1.5 w-8 rounded-full bg-[#FC8019]" />
                <span className="h-1.5 w-4 rounded-full bg-[#EAE0D5]" />
              </div>
            </div>

            <Link
              to="/setup"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E5D8CA] hover:border-[#FC8019] text-xs font-bold text-[#1C1C1E] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Edit Group Setup</span>
            </Link>
          </div>

          <div className="space-y-1">
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#1C1C1E] tracking-tight">
              Complete Group Food Combos
            </h1>
            <p className="text-sm sm:text-base text-[#6B7280] max-w-2xl">
              Every card below feeds your entire group from <strong>one single restaurant</strong> with exact Veg and Non-Veg quantities and real menu prices.
            </p>
          </div>
        </header>

        {/* Compact Group Summary Bar */}
        <section className="rounded-3xl bg-[#1C1C1E] text-white p-5 sm:p-6 shadow-lg">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#FC8019]">
                Group Summary
              </p>
              <h2 className="font-display font-extrabold text-xl sm:text-2xl text-white">
                {groupConfig.groupName || 'Your Group'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold tabular-nums">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-white">
                <Users className="w-3.5 h-3.5 text-[#FC8019]" />
                {counts.totalMembers} Total
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0F8A65]/25 border border-[#0F8A65]/50 text-[#6EE7B7]">
                <DietaryIcon type="veg" />
                {counts.vegCount} Veg
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D9381E]/25 border border-[#D9381E]/50 text-[#FCA5A5]">
                <DietaryIcon type="non-veg" />
                {counts.nonVegCount} Non-Veg
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-white">
                <MealIcon className="w-3.5 h-3.5 text-[#FC8019]" />
                {mealType}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FC8019] text-white">
                <Wallet className="w-3.5 h-3.5" />
                {budgetLevel} · {formatINR(groupBudget)}
              </span>
            </div>
          </div>
        </section>

        {/* Single-Restaurant Selector */}
        {restaurants.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                One Restaurant Per Complete Group Combo
              </p>
              <span className="text-[11px] font-semibold text-[#0F8A65] bg-[#E7F7F2] px-2.5 py-0.5 rounded-full">
                Never mixes dishes across restaurants
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {restaurants.map((rest) => {
                const active = rest._id === selectedRestaurantId;
                const cleanName = rest.restaurantName.replace(/\s*\(Sample\)\s*/i, '');
                const compat = restaurantCompatibility[rest._id];
                return (
                  <button
                    key={rest._id}
                    type="button"
                    onClick={() => selectRestaurant(rest._id)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                      active
                        ? 'bg-[#1C1C1E] border-[#1C1C1E] text-white shadow-lg'
                        : 'bg-white border-[#EFE6DC] text-[#1C1C1E] hover:border-[#FC8019]/60 hover:bg-[#FFFBF7]'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[#FC8019] text-white'
                          : 'bg-[#FFF3E8] text-[#FC8019]'
                      }`}
                    >
                      <Store className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold text-xs sm:text-sm truncate">
                        {cleanName}
                      </p>
                      <p
                        className={`text-[11px] flex items-center gap-1 mt-0.5 truncate ${
                          active ? 'text-gray-300' : 'text-[#6B7280]'
                        }`}
                      >
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>
                          {String(rest.location || '').replace(/\s*\(Sample\)\s*/i, '')}
                        </span>
                      </p>
                      {compat && (
                        <p
                          className={`text-[10px] font-bold mt-1.5 ${
                            compat.feasible
                              ? active
                                ? 'text-[#6EE7B7]'
                                : 'text-[#0F8A65]'
                              : active
                              ? 'text-[#FCA5A5]'
                              : 'text-[#B91C1C]'
                          }`}
                        >
                          {compat.feasible
                            ? `${compat.count} complete ${
                                compat.count === 1 ? 'combo' : 'combos'
                              }`
                            : 'Cannot fulfill full group'}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {usedAllDayFallback && !loading.menu && !apiLoading && (
          <div className="rounded-2xl px-4 py-3 bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              This restaurant does not tag dedicated {mealType.toLowerCase()} items, so we are showing its available all-day dishes honestly with actual menu prices.
            </span>
          </div>
        )}

        {apiFallbackReason && !useBackendResult && !apiLoading && (
          <div className="rounded-2xl px-4 py-2.5 bg-[#FFF7EE] border border-[#F0E4D7] text-[11px] text-[#6B7280]">
            Showing combos computed directly from the fetched restaurant menu data.
          </div>
        )}

        {/* Loading State */}
        {loading.restaurants || loading.menu || apiLoading ? (
          <div className="bg-white rounded-3xl p-14 border border-[#EFE6DC] text-center space-y-3">
            <Loader2 className="w-8 h-8 text-[#FC8019] animate-spin mx-auto" />
            <p className="font-display font-bold text-base text-[#1C1C1E]">
              Building complete {mealType.toLowerCase()} group combos...
            </p>
            <p className="text-xs text-[#6B7280]">
              Checking single-restaurant availability for {counts.vegCount} Veg and{' '}
              {counts.nonVegCount} Non-Veg members.
            </p>
          </div>
        ) : restaurants.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 border border-[#EFE6DC] text-center space-y-3">
            <Store className="w-10 h-10 text-[#FC8019] mx-auto" />
            <h2 className="font-display font-bold text-lg text-[#1C1C1E]">
              No restaurants available right now
            </h2>
            <p className="text-sm text-[#6B7280]">
              Please ensure the backend server and database are running with active restaurant menus.
            </p>
          </div>
        ) : completeCombos.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-[#EFE6DC] text-center space-y-3">
            <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
            <h2 className="font-display font-bold text-lg text-[#1C1C1E]">
              No Complete Group Combo Available at This Restaurant
            </h2>
            <p className="text-sm text-[#6B7280] max-w-xl mx-auto">
              {emptyReason ||
                'This restaurant does not currently offer valid dishes for every member in your group for the selected meal type.'}
            </p>
            <p className="text-xs text-[#6B7280]">
              {anyCompatibleRestaurant
                ? 'Choose another highlighted restaurant above that can fulfill the complete group order.'
                : 'Try changing the meal type or dietary counts in Group Setup.'}
            </p>
          </div>
        ) : (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#1C1C1E]">
                Showing{' '}
                <span className="text-[#FC8019] tabular-nums">
                  {completeCombos.length}
                </span>{' '}
                distinct complete group{' '}
                {completeCombos.length === 1 ? 'combo' : 'combos'} from{' '}
                <span className="text-[#C85600]">
                  {String(selectedRestaurant?.restaurantName || '').replace(
                    /\s*\(Sample\)\s*/i,
                    ''
                  )}
                </span>
              </p>
              <span className="text-xs text-[#6B7280]">
                All prices are actual menu prices · Never altered
              </span>
            </div>

            <div className="space-y-6">
              {completeCombos.map((combo) => (
                <CompleteGroupComboCard
                  key={combo.id}
                  combo={combo}
                  isSelected={workflow.selectedCompleteCombo?.id === combo.id}
                  choosing={choosingComboId === combo.id}
                  onChoose={handleChooseCompleteCombo}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
