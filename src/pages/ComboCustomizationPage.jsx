import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Loader2,
  Lock,
  Store,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useCombo } from '../context/ComboContext';
import DietaryBadge, { DietaryIcon } from '../components/DietaryBadge';
import DishVisual from '../components/DishVisual';
import StudentPlatterCard from '../components/StudentPlatterCard';
import {
  classifyMenuItemRole,
  evaluateDishSafetyForMember,
  getMealFilteredMenu,
  isVegDish,
} from '../utils/comboEngine';
import {
  isVerifiedNonVegItem,
  isVerifiedVegItem,
} from '../utils/dietaryRules';
import { restaurantService } from '../services/restaurantService';
import { normalizeMealType } from '../utils/budgetAllocation';

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

function PriceDiffBadge({ diff }) {
  if (!diff) {
    return (
      <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[11px] font-semibold">
        No change
      </span>
    );
  }
  if (diff > 0) {
    return (
      <span className="px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-[11px] font-bold tabular-nums">
        +{formatINR(diff)}
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full bg-[#E7F7F2] text-[#0F8A65] text-[11px] font-bold tabular-nums">
      −{formatINR(Math.abs(diff))}
    </span>
  );
}

const EXTRA_CATEGORY_ORDER = ['Main Dish', 'Side Dish', 'Drink', 'Dessert'];
const EXTRA_CATEGORY_LABELS = {
  'Main Dish': 'Main Dishes',
  'Side Dish': 'Side Dishes',
  Drink: 'Drinks',
  Dessert: 'Desserts',
};

function StrictDietaryAddPanel({
  kind, // 'Veg' | 'Non-Veg'
  platters,
  menuBuckets,
  cleanRestName,
  selectedMemberId,
  onSelectMember,
  activeTab,
  onSelectTab,
  onAddItem,
  sectionRef,
}) {
  const isVeg = kind === 'Veg';
  const tabs = EXTRA_CATEGORY_ORDER.filter((cat) => (menuBuckets[cat] || []).length > 0);
  const effectiveTab = tabs.includes(activeTab) ? activeTab : tabs[0] || 'Side Dish';
  const validTargetId = platters.some((p) => String(p.memberId) === String(selectedMemberId))
    ? selectedMemberId
    : platters[0]?.memberId;
  const targetPlatter = platters.find((p) => String(p.memberId) === String(validTargetId)) || platters[0];

  if (!platters.length) return null;

  return (
    <div
      ref={sectionRef}
      className={`rounded-3xl p-5 border shadow-sm space-y-4 scroll-mt-24 ${
        isVeg
          ? 'bg-[#F5FCF8] border-[#CBE8DA]'
          : 'bg-[#FFF7F5] border-[#F3CBC0]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            className={`font-display font-extrabold text-base sm:text-lg flex items-center gap-2 ${
              isVeg ? 'text-[#0F8A65]' : 'text-[#D9381E]'
            }`}
          >
            <DietaryIcon type={isVeg ? 'veg' : 'non-veg'} size="md" />
            <span>{isVeg ? 'Add Veg Items' : 'Add Non-Veg Items'}</span>
          </h3>
          <p className="text-xs text-[#6B7280] mt-0.5">
            {isVeg
              ? `Verified vegetarian items only from ${cleanRestName}.`
              : `Verified non-vegetarian items only from ${cleanRestName}. Vegetarian sides are strictly excluded.`}
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
            isVeg
              ? 'bg-white text-[#0F8A65] border-[#B6E6D6]'
              : 'bg-white text-[#D9381E] border-[#F3CBC0]'
          }`}
        >
          {isVeg ? 'Veg Only' : 'Non-Veg Only'}
        </span>
      </div>

      {/* Member selector restricted strictly to this dietary group */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] mr-1">
          Add To:
        </span>
        {platters.map((p) => {
          const active = String(validTargetId) === String(p.memberId);
          return (
            <button
              key={`add-target-${p.memberId}`}
              type="button"
              onClick={() => onSelectMember(p.memberId)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                active
                  ? isVeg
                    ? 'bg-[#0F8A65] border-[#0F8A65] text-white shadow-sm'
                    : 'bg-[#D9381E] border-[#D9381E] text-white shadow-sm'
                  : 'bg-white border-[#E5D8CA] text-[#1C1C1E] hover:border-[#FC8019]'
              }`}
            >
              <DietaryIcon type={isVeg ? 'veg' : 'non-veg'} />
              <span>{p.memberName}</span>
            </button>
          );
        })}
      </div>

      {tabs.length === 0 ? (
        <div className="rounded-2xl p-4 bg-white/80 border border-black/5 text-xs text-[#6B7280]">
          {isVeg
            ? 'No additional verified vegetarian items are available for this meal at this restaurant.'
            : 'No additional verified non-vegetarian items are available for this meal at this restaurant.'}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 border-b border-black/5 pb-3">
            {tabs.map((cat) => {
              const active = effectiveTab === cat;
              return (
                <button
                  key={`${kind}-${cat}`}
                  type="button"
                  onClick={() => onSelectTab(cat)}
                  className={`px-3.5 py-1.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? isVeg
                        ? 'bg-[#0F8A65] text-white shadow-sm'
                        : 'bg-[#D9381E] text-white shadow-sm'
                      : 'bg-white text-[#6B7280] border border-black/5 hover:text-[#1C1C1E]'
                  }`}
                >
                  {EXTRA_CATEGORY_LABELS[cat]}{' '}
                  <span className="ml-1 opacity-75 tabular-nums">
                    ({menuBuckets[cat].length})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(menuBuckets[effectiveTab] || []).map((dish) => {
              const safety = targetPlatter
                ? evaluateDishSafetyForMember(dish, {
                    ...targetPlatter,
                    dietary: isVeg ? 'veg' : 'non-veg',
                    dietaryPreference: isVeg ? 'Veg' : 'Non-Veg',
                  })
                : { eligible: true, warning: '', reason: '' };

              return (
                <div
                  key={`${kind}-${dish._id}`}
                  className={`rounded-2xl p-3 bg-white border flex items-center gap-3 transition-colors ${
                    safety.eligible
                      ? isVeg
                        ? 'border-[#CBE8DA] hover:border-[#0F8A65]'
                        : 'border-[#F3CBC0] hover:border-[#D9381E]'
                      : 'border-gray-200 opacity-60'
                  }`}
                >
                  <DishVisual
                    item={dish}
                    role={effectiveTab}
                    compact
                    showLabel={false}
                    className="w-14 h-14 shrink-0"
                    rounded="rounded-xl"
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <DietaryIcon type={isVeg ? 'veg' : 'non-veg'} />
                      <p className="font-display font-bold text-xs sm:text-sm text-[#1C1C1E] truncate">
                        {dish.itemName}
                      </p>
                    </div>
                    <p
                      className={`text-xs font-extrabold tabular-nums mt-0.5 ${
                        isVeg ? 'text-[#0F8A65]' : 'text-[#D9381E]'
                      }`}
                    >
                      {formatINR(dish.price)}
                    </p>
                    {!safety.eligible && safety.reason && (
                      <p className="text-[10px] text-[#B91C1C] font-medium mt-0.5 leading-tight">
                        {safety.reason}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!safety.eligible || !validTargetId}
                    onClick={() =>
                      onAddItem(validTargetId, dish, effectiveTab, safety.warning)
                    }
                    className={`px-3.5 py-1.5 rounded-full text-white text-xs font-bold transition-colors cursor-pointer disabled:bg-gray-300 disabled:cursor-not-allowed shrink-0 ${
                      isVeg
                        ? 'bg-[#0F8A65] hover:bg-[#0B6F51]'
                        : 'bg-[#D9381E] hover:bg-[#B92D17]'
                    }`}
                  >
                    Add +
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function ComboCustomizationPage() {
  const {
    groupId,
    groupConfig,
    members,
    restaurants,
    selectedRestaurantId,
    restaurantMenu,
    workflow,
    selectRestaurant,
    updatePlatterItemQty,
    removePlatterItem,
    replacePlatterItem,
    addItemToPlatter,
    persistPlatterToBackend,
    confirmOrderOnBackend,
    isOrderLocked,
    confirmingOrder,
  } = useCombo();
  const navigate = useNavigate();

  const [replaceTarget, setReplaceTarget] = useState(null); // { platter, section, item }
  const [vegAddMemberId, setVegAddMemberId] = useState('');
  const [nonVegAddMemberId, setNonVegAddMemberId] = useState('');
  const [vegExtraTab, setVegExtraTab] = useState('Side Dish');
  const [nonVegExtraTab, setNonVegExtraTab] = useState('Side Dish');
  const [backendVegMenu, setBackendVegMenu] = useState(null);
  const [backendNonVegMenu, setBackendNonVegMenu] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [syncState, setSyncState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [mobileSummaryExpanded, setMobileSummaryExpanded] = useState(false);

  const vegAddSectionRef = useRef(null);
  const nonVegAddSectionRef = useRef(null);
  const saveTimerRef = useRef(null);

  const mealType = normalizeMealType(groupConfig.mealTime || workflow.mealType);

  const activeRestaurantId =
    workflow.selectedCompleteCombo?.restaurantId ||
    workflow.selectedVegCombo?.restaurantId ||
    workflow.selectedNonVegCombo?.restaurantId ||
    selectedRestaurantId;

  const selectedRestaurant = useMemo(
    () => restaurants.find((r) => r._id === activeRestaurantId) || null,
    [restaurants, activeRestaurantId]
  );

  // Ensure menu for selected restaurant is loaded when refreshing directly on /customize
  useEffect(() => {
    if (activeRestaurantId && activeRestaurantId !== selectedRestaurantId) {
      selectRestaurant(activeRestaurantId);
    }
  }, [activeRestaurantId, selectedRestaurantId, selectRestaurant]);

  // Fetch strictly separated Veg and Non-Veg menus from backend API for Add Items
  useEffect(() => {
    let active = true;
    if (!activeRestaurantId) return () => { active = false; };
    Promise.all([
      restaurantService.getRestaurantMenu(activeRestaurantId, { dietaryType: 'Veg' }),
      restaurantService.getRestaurantMenu(activeRestaurantId, { dietaryType: 'Non-Veg' }),
    ])
      .then(([vegRes, nvRes]) => {
        if (!active) return;
        setBackendVegMenu({ restId: activeRestaurantId, items: vegRes.data || [] });
        setBackendNonVegMenu({ restId: activeRestaurantId, items: nvRes.data || [] });
      })
      .catch(() => {
        if (!active) return;
        setBackendVegMenu(null);
        setBackendNonVegMenu(null);
      });
    return () => {
      active = false;
    };
  }, [activeRestaurantId]);

  const memberPlatters = useMemo(
    () => workflow.memberPlatters || [],
    [workflow.memberPlatters]
  );
  // Common/shared sides are strictly eliminated
  const sharedExtras = useMemo(() => [], []);

  const vegPlatters = useMemo(
    () =>
      memberPlatters.filter(
        (p) => p.dietaryPreference !== 'Non-Veg' && p.dietary !== 'non-veg'
      ),
    [memberPlatters]
  );
  const nonVegPlatters = useMemo(
    () =>
      memberPlatters.filter(
        (p) => p.dietaryPreference === 'Non-Veg' || p.dietary === 'non-veg'
      ),
    [memberPlatters]
  );

  const completeCombo = workflow.selectedCompleteCombo || null;
  const hasVegSection = vegPlatters.length > 0;
  const hasNonVegSection = nonVegPlatters.length > 0;
  const hasPlatters = memberPlatters.length > 0;

  // Debounced server-side authoritative persistence whenever platter edits happen
  const platterFingerprint = useMemo(
    () => JSON.stringify({ memberPlatters, sharedExtras }),
    [memberPlatters, sharedExtras]
  );

  const mountedRef = useRef(false);
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (!groupId || !hasPlatters || isOrderLocked) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      setSyncState('saving');
      const res = await persistPlatterToBackend();
      setSyncState(res.ok ? 'saved' : 'error');
    }, 650);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [platterFingerprint, groupId, hasPlatters, isOrderLocked, persistPlatterToBackend]);

  // Live price calculations (recalculates immediately on every action)
  const pricing = useMemo(() => {
    let vegTotal = 0;
    let nonVegTotal = 0;
    let extraTotal = 0;

    const studentRows = memberPlatters.map((p) => {
      const itemsSum =
        (p.mainItems || []).reduce((s, i) => s + Number(i.unitPrice) * Number(i.quantity), 0) +
        (p.sideItems || []).reduce((s, i) => s + Number(i.unitPrice) * Number(i.quantity), 0) +
        (p.extraItems || []).reduce((s, i) => s + Number(i.unitPrice) * Number(i.quantity), 0);
      const isNonVeg = p.dietaryPreference === 'Non-Veg' || p.dietary === 'non-veg';
      if (isNonVeg) nonVegTotal += itemsSum;
      else vegTotal += itemsSum;
      return {
        memberId: p.memberId,
        memberName: p.memberName,
        dietary: isNonVeg ? 'non-veg' : 'veg',
        total: Math.round(itemsSum * 100) / 100,
      };
    });

    const sharedSum = 0;
    extraTotal = 0;

    vegTotal = Math.round(vegTotal * 100) / 100;
    nonVegTotal = Math.round(nonVegTotal * 100) / 100;
    extraTotal = Math.round(extraTotal * 100) / 100;

    const finalTotal = Math.round((vegTotal + nonVegTotal + extraTotal) * 100) / 100;
    const originalTotal =
      Number(workflow.originalComboTotal || 0) ||
      Number(workflow.selectedCompleteCombo?.totalPrice || 0) ||
      Math.round(
        (Number(workflow.selectedVegCombo?.totalPrice || 0) +
          Number(workflow.selectedNonVegCombo?.totalPrice || 0)) *
          100
      ) / 100;

    const priceDiffFromOriginal = Math.round((finalTotal - originalTotal) * 100) / 100;
    const count = memberPlatters.length || members.length || 1;
    const perPerson = Math.round((finalTotal / count) * 100) / 100;
    const groupBudget = Number(groupConfig.totalBudget || 0);
    const isOverBudget = groupBudget > 0 && finalTotal > groupBudget;
    const overBy = isOverBudget ? Math.round((finalTotal - groupBudget) * 100) / 100 : 0;
    const remaining = !isOverBudget ? Math.max(0, Math.round((groupBudget - finalTotal) * 100) / 100) : 0;

    return {
      studentRows,
      vegTotal,
      nonVegTotal,
      extraTotal,
      sharedSum: Math.round(sharedSum * 100) / 100,
      originalTotal,
      finalTotal,
      priceDiffFromOriginal,
      perPerson,
      groupBudget,
      isOverBudget,
      overBy,
      remaining,
    };
  }, [memberPlatters, workflow.originalComboTotal, workflow.selectedCompleteCombo, workflow.selectedVegCombo, workflow.selectedNonVegCombo, members.length, groupConfig.totalBudget]);

  const buildBucketsForDietary = (sourceItems, filterFn) => {
    const verified = (sourceItems || []).filter((i) => i && i.available === true && filterFn(i));
    const mealPool = getMealFilteredMenu(verified, mealType).items;
    const mergedMap = new Map();
    mealPool.forEach((i) => mergedMap.set(String(i._id), i));
    verified.forEach((i) => {
      const role = classifyMenuItemRole(i);
      if (role === 'Drink' || role === 'Dessert') {
        mergedMap.set(String(i._id), i);
      }
    });
    const buckets = { 'Main Dish': [], 'Side Dish': [], Drink: [], Dessert: [] };
    mergedMap.forEach((dish) => {
      const role = classifyMenuItemRole(dish);
      if (buckets[role]) buckets[role].push(dish);
    });
    return buckets;
  };

  // Strictly separated Veg-only menu buckets (defense-in-depth: backend filter + client classifier)
  const vegMenuBuckets = useMemo(() => {
    const src =
      backendVegMenu && backendVegMenu.restId === activeRestaurantId
        ? backendVegMenu.items
        : restaurantMenu.available || [];
    return buildBucketsForDietary(src, isVerifiedVegItem);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendVegMenu, activeRestaurantId, restaurantMenu.available, mealType]);

  // Strictly separated Non-Veg-only menu buckets (Veg sides & UNKNOWN items NEVER appear!)
  const nonVegMenuBuckets = useMemo(() => {
    const src =
      backendNonVegMenu && backendNonVegMenu.restId === activeRestaurantId
        ? backendNonVegMenu.items
        : restaurantMenu.available || [];
    return buildBucketsForDietary(src, isVerifiedNonVegItem);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendNonVegMenu, activeRestaurantId, restaurantMenu.available, mealType]);

  // Replacement options: strictly same role, same restaurant, meal-aware, AND STRICT same dietary category!
  const replacementOptions = useMemo(() => {
    if (!replaceTarget) return [];
    const { platter, section, item } = replaceTarget;
    const isNonVegPlatter =
      platter.dietaryPreference === 'Non-Veg' || platter.dietary === 'non-veg';
    const targetRole = section === 'mainItems' ? 'Main Dish' : 'Side Dish';

    const sourcePool = isNonVegPlatter
      ? backendNonVegMenu && backendNonVegMenu.restId === activeRestaurantId
        ? backendNonVegMenu.items
        : restaurantMenu.available || []
      : backendVegMenu && backendVegMenu.restId === activeRestaurantId
      ? backendVegMenu.items
      : restaurantMenu.available || [];

    const mealPool = getMealFilteredMenu(sourcePool, mealType).items;
    const dietaryFilter = isNonVegPlatter ? isVerifiedNonVegItem : isVerifiedVegItem;

    const candidateMember = {
      dietary: isNonVegPlatter ? 'non-veg' : 'veg',
      dietaryPreference: isNonVegPlatter ? 'Non-Veg' : 'Veg',
      allergies: platter.allergies || [],
      excludedIngredients: platter.excludedIngredients || [],
    };

    return mealPool
      .filter((dish) => dietaryFilter(dish))
      .filter((dish) => String(dish._id) !== String(item.menuItemId))
      .filter((dish) => classifyMenuItemRole(dish) === targetRole)
      .map((dish) => {
        const safety = evaluateDishSafetyForMember(dish, candidateMember);
        const priceDiff = Math.round((Number(dish.price) - Number(item.unitPrice)) * 100) / 100;
        return {
          dish,
          eligible: safety.eligible,
          warning: safety.warning,
          reason: safety.reason,
          priceDiff,
        };
      })
      .sort((a, b) => Number(b.eligible) - Number(a.eligible) || Number(a.dish.price) - Number(b.dish.price));
  }, [replaceTarget, backendVegMenu, backendNonVegMenu, activeRestaurantId, restaurantMenu.available, mealType]);

  const handleQuickAddJump = (memberId, preferredRole = null) => {
    const platter = memberPlatters.find((p) => String(p.memberId) === String(memberId));
    const isNonVeg =
      platter?.dietaryPreference === 'Non-Veg' || platter?.dietary === 'non-veg';
    if (isNonVeg) {
      setNonVegAddMemberId(memberId);
      setNonVegExtraTab(preferredRole || 'Side Dish');
      setTimeout(() => {
        nonVegAddSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      setVegAddMemberId(memberId);
      setVegExtraTab(preferredRole || 'Side Dish');
      setTimeout(() => {
        vegAddSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  // Hard redirect if order is already confirmed & locked (covers direct URL navigation & refresh!)
  if (isOrderLocked) {
    return (
      <Navigate
        to="/order-confirmed"
        replace
        state={{ redirectedFromLocked: true }}
      />
    );
  }

  if (!hasPlatters) {
    return (
      <div className="bg-[#FFFBF5] min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full bg-white rounded-3xl p-8 border border-[#EFE6DC] shadow-sm text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF3E8] text-[#FC8019] flex items-center justify-center mx-auto">
            <UtensilsCrossed className="w-7 h-7" />
          </div>
          <h1 className="font-display font-extrabold text-2xl text-[#1C1C1E]">
            Choose a Smart Combo First
          </h1>
          <p className="text-sm text-[#6B7280]">
            Select your {mealType.toLowerCase()} combo from Smart Combos to build and customize every student&apos;s Tamil Nadu platter.
          </p>
          <Link
            to="/combos"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] text-white font-display font-bold text-sm shadow-lg shadow-[#FC8019]/25"
          >
            <span>Go to Smart Combos</span>
          </Link>
        </div>
      </div>
    );
  }

  const cleanRestName = String(selectedRestaurant?.restaurantName || 'Selected Restaurant').replace(
    /\s*\(Sample\)\s*/i,
    ''
  );

  return (
    <div className="bg-[#FFFBF5] min-h-[calc(100vh-140px)] pb-24 lg:pb-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-7">
        {/* Step Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#FC8019]">
                Step 3 of 3 – Customize Platter
              </p>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-1.5 w-4 rounded-full bg-[#FC8019]/50" />
                <span className="h-1.5 w-4 rounded-full bg-[#FC8019]/50" />
                <span className="h-1.5 w-8 rounded-full bg-[#FC8019]" />
              </div>
            </div>
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#1C1C1E] tracking-tight">
              Customize Your Complete Group Combo
            </h1>
            <p className="text-sm sm:text-base text-[#6B7280]">
              Adjust quantities, swap dishes from {cleanRestName}, or add sides, drinks &amp; desserts across both Veg and Non-Veg platter sections.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            {syncState === 'saving' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#EFE6DC] text-xs font-semibold text-[#6B7280]">
                <Loader2 className="w-3 h-3 animate-spin text-[#FC8019]" />
                Saving...
              </span>
            )}
            {syncState === 'saved' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E7F7F2] border border-[#B6E6D6] text-xs font-semibold text-[#0F8A65]">
                <CheckCircle2 className="w-3 h-3" />
                Saved
              </span>
            )}
            <Link
              to="/combos"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white border border-[#E5D8CA] hover:border-[#FC8019] text-xs font-bold text-[#1C1C1E] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Change Combo</span>
            </Link>
          </div>
        </div>

        {/* Selected Combo Overview Banner */}
        <section className="rounded-3xl bg-[#1C1C1E] text-white p-5 sm:p-6 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FC8019] text-white font-bold">
                <Store className="w-3.5 h-3.5" />
                {cleanRestName}
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 text-gray-200 font-semibold">
                {mealType}
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/10 text-gray-200 font-semibold tabular-nums">
                <Users className="w-3.5 h-3.5" />
                {memberPlatters.length} {memberPlatters.length === 1 ? 'Member' : 'Members'}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display font-extrabold text-lg sm:text-xl text-white">
                  {completeCombo?.comboName || 'Complete Group Combo'}
                </h2>
                {completeCombo?.categoryTag && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-bold text-[#FC8019]">
                    {completeCombo.categoryTag}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-300 tabular-nums">
                {hasVegSection && (
                  <span className="inline-flex items-center gap-1.5">
                    <DietaryBadge type="veg" short />
                    <span>{vegPlatters.length} Veg ({formatINR(pricing.vegTotal)})</span>
                  </span>
                )}
                {hasNonVegSection && (
                  <span className="inline-flex items-center gap-1.5">
                    <DietaryBadge type="non-veg" short />
                    <span>{nonVegPlatters.length} Non-Veg ({formatINR(pricing.nonVegTotal)})</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0 border-t lg:border-t-0 lg:border-l border-white/15 pt-4 lg:pt-0 lg:pl-6 tabular-nums">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold">
                Original Combo
              </p>
              <p className="font-display font-extrabold text-xl text-white">
                {formatINR(pricing.originalTotal)}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold">
                Customized Total
              </p>
              <p className="font-display font-extrabold text-2xl text-[#FC8019]">
                {formatINR(pricing.finalTotal)}
              </p>
            </div>
          </div>
        </section>

        {/* Budget Validation Banner (exact wording required) */}
        {pricing.groupBudget > 0 && (
          <div
            className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 text-sm font-semibold ${
              pricing.isOverBudget
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                : 'bg-[#E7F7F2] border-[#B6E6D6] text-[#0F8A65]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {pricing.isOverBudget ? (
                <AlertTriangle className="w-5 h-5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 shrink-0" />
              )}
              <span>
                {pricing.isOverBudget
                  ? 'Your customized platter exceeds the selected budget.'
                  : 'Your platter is within the selected budget.'}
              </span>
            </div>
            <span className="text-xs font-bold tabular-nums px-3 py-1 rounded-full bg-white/80">
              {pricing.isOverBudget
                ? `Over by ${formatINR(pricing.overBy)} (Budget: ${formatINR(pricing.groupBudget)})`
                : `${formatINR(pricing.remaining)} left of ${formatINR(pricing.groupBudget)}`}
            </span>
          </div>
        )}

        {/* Main Two-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* LEFT: Complete Group Combo Veg & Non-Veg Platter Sections + Shared Extras + Add More Items */}
          <div className="lg:col-span-8 space-y-7">
            {hasVegSection && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 border-[#CBE8DA]">
                  <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#0F8A65] flex items-center gap-2">
                    <DietaryIcon type="veg" size="md" />
                    <span>
                      Vegetarian Platter Section ({vegPlatters.length}{' '}
                      {vegPlatters.length === 1 ? 'Member' : 'Members'})
                    </span>
                  </h2>
                  <span className="font-display font-extrabold text-base text-[#0F8A65] tabular-nums">
                    {formatINR(pricing.vegTotal)}
                  </span>
                </div>
                <div className="space-y-4">
                  {vegPlatters.map((platter, idx) => (
                    <StudentPlatterCard
                      key={platter.memberId}
                      platter={platter}
                      index={idx}
                      onQtyChange={updatePlatterItemQty}
                      onRemove={removePlatterItem}
                      onReplace={(targetPlatter, section, item) =>
                        setReplaceTarget({ platter: targetPlatter, section, item })
                      }
                      onQuickAdd={handleQuickAddJump}
                    />
                  ))}
                </div>
                <StrictDietaryAddPanel
                  kind="Veg"
                  platters={vegPlatters}
                  menuBuckets={vegMenuBuckets}
                  cleanRestName={cleanRestName}
                  selectedMemberId={vegAddMemberId}
                  onSelectMember={setVegAddMemberId}
                  activeTab={vegExtraTab}
                  onSelectTab={setVegExtraTab}
                  onAddItem={addItemToPlatter}
                  sectionRef={vegAddSectionRef}
                />
              </section>
            )}

            {hasNonVegSection && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 border-[#F3CBC0]">
                  <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#D9381E] flex items-center gap-2">
                    <DietaryIcon type="non-veg" size="md" />
                    <span>
                      Non-Vegetarian Platter Section ({nonVegPlatters.length}{' '}
                      {nonVegPlatters.length === 1 ? 'Member' : 'Members'})
                    </span>
                  </h2>
                  <span className="font-display font-extrabold text-base text-[#D9381E] tabular-nums">
                    {formatINR(pricing.nonVegTotal)}
                  </span>
                </div>
                <div className="space-y-4">
                  {nonVegPlatters.map((platter, idx) => (
                    <StudentPlatterCard
                      key={platter.memberId}
                      platter={platter}
                      index={vegPlatters.length + idx}
                      onQtyChange={updatePlatterItemQty}
                      onRemove={removePlatterItem}
                      onReplace={(targetPlatter, section, item) =>
                        setReplaceTarget({ platter: targetPlatter, section, item })
                      }
                      onQuickAdd={handleQuickAddJump}
                    />
                  ))}
                </div>
                <StrictDietaryAddPanel
                  kind="Non-Veg"
                  platters={nonVegPlatters}
                  menuBuckets={nonVegMenuBuckets}
                  cleanRestName={cleanRestName}
                  selectedMemberId={nonVegAddMemberId}
                  onSelectMember={setNonVegAddMemberId}
                  activeTab={nonVegExtraTab}
                  onSelectTab={setNonVegExtraTab}
                  onAddItem={addItemToPlatter}
                  sectionRef={nonVegAddSectionRef}
                />
              </section>
            )}
          </div>

          {/* RIGHT: Sticky Live Price Summary */}
          <aside className="lg:col-span-4 bg-white rounded-3xl p-6 border border-[#EFE6DC] shadow-sm space-y-5 lg:sticky lg:top-24">
            <div className="flex items-center justify-between pb-3 border-b border-[#F2EAE1]">
              <h2 className="font-display font-extrabold text-lg text-[#1C1C1E]">
                Live Price Summary
              </h2>
              <span className="text-[11px] font-bold text-[#FC8019] bg-[#FFF3E8] px-2.5 py-1 rounded-full">
                {mealType}
              </span>
            </div>

            {/* 1. Individual Student Platter Totals */}
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                Student Platters
              </p>
              <div className="space-y-1.5 text-xs tabular-nums">
                {pricing.studentRows.map((row) => (
                  <div key={row.memberId} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[#374151] font-medium truncate">
                      <DietaryIcon type={row.dietary} />
                      <span className="truncate">{row.memberName}</span>
                    </span>
                    <span className="font-bold text-[#1C1C1E] shrink-0">
                      {formatINR(row.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 2. Breakdown */}
            <div className="space-y-2 pt-3 border-t border-[#F2EAE1] text-sm tabular-nums">
              {hasVegSection && (
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Veg Platter Subtotal</span>
                  <span className="font-semibold text-[#0F8A65]">{formatINR(pricing.vegTotal)}</span>
                </div>
              )}
              {hasNonVegSection && (
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Non-Veg Platter Subtotal</span>
                  <span className="font-semibold text-[#D9381E]">{formatINR(pricing.nonVegTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs text-[#6B7280] pt-2 border-t border-[#F2EAE1]">
                <span>Original Combo Price</span>
                <span>{formatINR(pricing.originalTotal)}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#6B7280]">Price Difference</span>
                <PriceDiffBadge diff={pricing.priceDiffFromOriginal} />
              </div>
              <div className="flex justify-between text-xs text-[#6B7280]">
                <span>Per-Person Cost</span>
                <span className="font-bold text-[#1C1C1E]">{formatINR(pricing.perPerson)}</span>
              </div>
            </div>

            {/* 3. Final Customized Total Card */}
            <div className="rounded-2xl p-4 bg-[#1C1C1E] text-white space-y-2 tabular-nums">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-gray-300">
                  Final Total
                </span>
                <span className="font-display font-extrabold text-3xl text-[#FC8019]">
                  {formatINR(pricing.finalTotal)}
                </span>
              </div>

              {pricing.groupBudget > 0 && (
                <p
                  className={`text-xs font-semibold leading-snug ${
                    pricing.isOverBudget ? 'text-[#FCA5A5]' : 'text-[#6EE7B7]'
                  }`}
                >
                  {pricing.isOverBudget
                    ? `Your customized platter exceeds the selected budget by ${formatINR(pricing.overBy)}.`
                    : `Your platter is within the selected budget (${formatINR(pricing.remaining)} left).`}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={async () => {
                setConfirmError('');
                setConfirmDialogOpen(false);
                if (groupId) await persistPlatterToBackend();
                setReviewOpen(true);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] text-white font-display font-bold text-sm shadow-lg shadow-[#FC8019]/25 transition-all cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Review Final Platter</span>
            </button>

            <p className="text-[11px] text-center text-[#9CA3AF] leading-relaxed">
              Prices are taken directly from {cleanRestName}&apos;s menu and recalculated live.
            </p>
          </aside>
        </div>
      </div>

      {/* Mobile Compact Sticky Total Bar */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-30">
        <div className="rounded-2xl bg-[#1C1C1E] text-white px-4 py-3 shadow-2xl border border-white/10">
          {mobileSummaryExpanded && (
            <div className="pb-3 mb-3 border-b border-white/15 space-y-1 text-xs tabular-nums">
              {hasVegSection && (
                <div className="flex justify-between text-gray-300">
                  <span>Veg Subtotal</span>
                  <span>{formatINR(pricing.vegTotal)}</span>
                </div>
              )}
              {hasNonVegSection && (
                <div className="flex justify-between text-gray-300">
                  <span>Non-Veg Subtotal</span>
                  <span>{formatINR(pricing.nonVegTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-gray-300">
                <span>Extras</span>
                <span>{formatINR(pricing.extraTotal)}</span>
              </div>
              <div className="flex justify-between text-gray-300">
                <span>Per Person</span>
                <span>{formatINR(pricing.perPerson)}</span>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileSummaryExpanded((p) => !p)}
              className="text-left tabular-nums cursor-pointer"
            >
              <p className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold flex items-center gap-1">
                <span>Total ({memberPlatters.length})</span>
                {mobileSummaryExpanded ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronUp className="w-3 h-3" />
                )}
              </p>
              <p className="font-display font-extrabold text-xl text-[#FC8019] leading-tight">
                {formatINR(pricing.finalTotal)}
              </p>
            </button>
            <button
              type="button"
              onClick={async () => {
                setConfirmError('');
                setConfirmDialogOpen(false);
                if (groupId) await persistPlatterToBackend();
                setReviewOpen(true);
              }}
              className="px-5 py-2.5 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] text-white font-display font-bold text-xs shadow-md cursor-pointer"
            >
              Review Order
            </button>
          </div>
        </div>
      </div>

      {/* Dish Replacement Modal */}
      {replaceTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-[#EFE6DC] max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE6DC] flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#FC8019]">
                  {replaceTarget.platter.memberName} ·{' '}
                  {replaceTarget.section === 'mainItems' ? 'Main Dish Swap' : 'Side Dish Swap'}
                </p>
                <h2 className="font-display font-extrabold text-lg text-[#1C1C1E]">
                  Replace {replaceTarget.item.itemName}
                </h2>
                <p className="text-xs text-[#6B7280] tabular-nums">
                  Current price: <strong className="text-[#1C1C1E]">{formatINR(replaceTarget.item.unitPrice)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplaceTarget(null)}
                className="p-2 rounded-full hover:bg-[#FFF3E8] text-[#1C1C1E] cursor-pointer"
                aria-label="Close replacement dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {replacementOptions.length === 0 ? (
                <div className="text-center py-8 text-sm text-[#6B7280]">
                  No other{' '}
                  {replaceTarget.section === 'mainItems' ? 'main dishes' : 'side dishes'} are available for {mealType.toLowerCase()} at {cleanRestName}.
                </div>
              ) : (
                replacementOptions.map(({ dish, eligible, warning, reason, priceDiff }) => (
                  <div
                    key={dish._id}
                    className={`rounded-2xl p-3.5 border flex flex-col sm:flex-row sm:items-center gap-3 ${
                      eligible
                        ? 'bg-[#FFFBF7] border-[#EFE6DC]'
                        : 'bg-gray-50 border-gray-200 opacity-60'
                    }`}
                  >
                    <DishVisual
                      item={dish}
                      role={replaceTarget.section === 'mainItems' ? 'Main Dish' : 'Side Dish'}
                      compact
                      showLabel={false}
                      className="w-14 h-14 shrink-0"
                      rounded="rounded-xl"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <DietaryIcon type={isVegDish(dish) ? 'veg' : 'non-veg'} />
                        <h3 className="font-display font-bold text-sm text-[#1C1C1E]">
                          {dish.itemName}
                        </h3>
                        <PriceDiffBadge diff={priceDiff} />
                      </div>
                      <p className="text-xs text-[#6B7280] tabular-nums">
                        {formatINR(replaceTarget.item.unitPrice)} →{' '}
                        <strong className="text-[#1C1C1E]">{formatINR(dish.price)}</strong>
                      </p>
                      {!eligible && reason && (
                        <p className="text-xs text-[#B91C1C] font-medium">{reason}</p>
                      )}
                      {eligible && warning && (
                        <p className="text-xs text-amber-800 font-medium flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{warning}</span>
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!eligible}
                      onClick={() => {
                        replacePlatterItem(
                          replaceTarget.platter.memberId,
                          replaceTarget.section,
                          replaceTarget.item.menuItemId,
                          replaceTarget.item.role,
                          dish,
                          warning
                        );
                        setReplaceTarget(null);
                      }}
                      className="px-4 py-2 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] disabled:bg-gray-300 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed shrink-0"
                    >
                      Replace
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Final Order Review Modal */}
      {reviewOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-[#EFE6DC] max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE6DC] flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-extrabold text-xl text-[#1C1C1E]">
                  Final Group Order Review
                </h2>
                <p className="text-xs text-[#6B7280]">
                  {groupConfig.groupName} · {completeCombo?.comboName || 'Complete Group Combo'} · {cleanRestName} · {mealType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="p-2 rounded-full hover:bg-[#FFF3E8] text-[#1C1C1E] cursor-pointer"
                aria-label="Close order review"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {/* Per-Student Breakdown */}
              <div className="space-y-2.5">
                <h3 className="font-display font-bold text-sm text-[#1C1C1E]">
                  Student Platters ({memberPlatters.length})
                </h3>
                <div className="divide-y divide-[#F2EAE1] border border-[#EFE6DC] rounded-2xl overflow-hidden">
                  {memberPlatters.map((p) => {
                    const pTotal = Math.round(
                      [...(p.mainItems || []), ...(p.sideItems || []), ...(p.extraItems || [])].reduce(
                        (s, i) => s + Number(i.unitPrice) * Number(i.quantity),
                        0
                      ) * 100
                    ) / 100;
                    return (
                      <div key={p.memberId} className="p-3.5 bg-white flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <DietaryBadge
                              type={p.dietaryPreference === 'Non-Veg' ? 'non-veg' : 'veg'}
                              short
                            />
                            <span className="font-display font-bold text-sm text-[#1C1C1E]">
                              {p.memberName}
                            </span>
                          </div>
                          <p className="text-xs text-[#4B5563]">
                            {(p.mainItems || []).map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}
                            {(p.sideItems || []).length > 0 &&
                              ` · Sides: ${p.sideItems.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}`}
                            {(p.extraItems || []).length > 0 &&
                              ` · Extras: ${p.extraItems.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}`}
                          </p>
                        </div>
                        <span className="font-display font-extrabold text-sm text-[#1C1C1E] tabular-nums">
                          {formatINR(pTotal)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Totals */}
              <div className="rounded-2xl p-4 bg-[#FFFBF7] border border-[#EFE6DC] space-y-2 text-sm tabular-nums">
                {hasVegSection && (
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Veg Platter Subtotal ({vegPlatters.length})</span>
                    <span className="font-semibold text-[#0F8A65]">{formatINR(pricing.vegTotal)}</span>
                  </div>
                )}
                {hasNonVegSection && (
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Non-Veg Platter Subtotal ({nonVegPlatters.length})</span>
                    <span className="font-semibold text-[#D9381E]">{formatINR(pricing.nonVegTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>Original Combo Total</span>
                  <span>{formatINR(pricing.originalTotal)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#6B7280]">Price Difference</span>
                  <PriceDiffBadge diff={pricing.priceDiffFromOriginal} />
                </div>
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>Average Per Person</span>
                  <span className="font-bold text-[#1C1C1E]">{formatINR(pricing.perPerson)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#E6D5C3]">
                  <span className="font-display font-bold text-base text-[#1C1C1E]">
                    Final Group Total
                  </span>
                  <span className="font-display font-extrabold text-xl text-[#FC8019]">
                    {formatINR(pricing.finalTotal)}
                  </span>
                </div>
                <p
                  className={`text-xs font-semibold ${
                    pricing.isOverBudget ? 'text-[#B91C1C]' : 'text-[#0F8A65]'
                  }`}
                >
                  {pricing.isOverBudget
                    ? `Your customized platter exceeds the selected budget by ${formatINR(pricing.overBy)}.`
                    : 'Your platter is within the selected budget.'}
                </p>
              </div>

              {confirmError && (
                <div className="rounded-2xl p-4 bg-[#FEF2F2] border border-[#FECACA] text-xs sm:text-sm text-[#B91C1C] font-medium flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{confirmError}</span>
                </div>
              )}

              <p className="rounded-2xl p-3.5 bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Order confirmation locks your group order inside ComboCrew. No live restaurant, Swiggy, or payment submission is performed in this prototype.
              </p>
            </div>

            <div className="px-6 py-4 border-t border-[#EFE6DC] bg-[#FFFBF7] flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={confirmingOrder}
                onClick={() => {
                  setConfirmDialogOpen(false);
                  setReviewOpen(false);
                }}
                className="px-5 py-2.5 rounded-full bg-white border border-[#E5D8CA] text-xs font-bold text-[#1C1C1E] cursor-pointer disabled:opacity-50"
              >
                Keep Customizing
              </button>
              <button
                type="button"
                disabled={confirmingOrder}
                onClick={() => {
                  setConfirmError('');
                  setConfirmDialogOpen(true);
                }}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-[#0F8A65] hover:bg-[#0B6F51] disabled:opacity-60 text-white font-display font-bold text-xs sm:text-sm shadow-lg shadow-[#0F8A65]/25 cursor-pointer transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm Group Order</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Lock Dialog */}
      {confirmDialogOpen && (
        <div className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-order-dialog-title"
            className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-[#EFE6DC] overflow-hidden"
          >
            <div className="p-6 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#FFF3E8] text-[#FC8019] flex items-center justify-center mx-auto">
                <Lock className="w-7 h-7" />
              </div>
              <h3
                id="confirm-order-dialog-title"
                className="font-display font-extrabold text-xl text-[#1C1C1E]"
              >
                Confirm Group Order?
              </h3>
              <p className="text-sm text-[#4B5563] leading-relaxed">
                Are you sure you want to confirm this group order? You cannot modify the order after confirmation.
              </p>
              <div className="rounded-2xl p-3 bg-[#FFFBF7] border border-[#EFE6DC] text-xs font-semibold text-[#1C1C1E] tabular-nums">
                {groupConfig.groupName} · {memberPlatters.length} Members · Total{' '}
                <strong className="text-[#FC8019]">{formatINR(pricing.finalTotal)}</strong>
              </div>

              {confirmError && (
                <div className="rounded-xl p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] font-medium text-left flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{confirmError}</span>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-[#FFFBF7] border-t border-[#EFE6DC] grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={confirmingOrder}
                onClick={() => {
                  setConfirmDialogOpen(false);
                  setConfirmError('');
                }}
                className="px-5 py-3 rounded-full bg-white border border-[#E5D8CA] hover:border-[#FC8019] text-xs font-bold text-[#1C1C1E] cursor-pointer disabled:opacity-50"
              >
                Go Back and Edit
              </button>
              <button
                type="button"
                disabled={confirmingOrder}
                onClick={async () => {
                  setConfirmError('');
                  const res = await confirmOrderOnBackend();
                  if (res.ok) {
                    setConfirmDialogOpen(false);
                    setReviewOpen(false);
                    navigate('/order-confirmed', { replace: true });
                    return;
                  }
                  if (res.orderLocked) {
                    setConfirmDialogOpen(false);
                    setReviewOpen(false);
                    navigate('/order-confirmed', {
                      replace: true,
                      state: { redirectedFromLocked: true },
                    });
                    return;
                  }
                  if (!res.duplicate) {
                    setConfirmError(
                      res.message ||
                        'Could not confirm the order right now. Your order remains editable.'
                    );
                  }
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#0F8A65] hover:bg-[#0B6F51] disabled:opacity-60 text-white font-display font-bold text-xs shadow-md shadow-[#0F8A65]/25 cursor-pointer"
              >
                {confirmingOrder ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Confirming...</span>
                  </>
                ) : (
                  <span>Yes, Confirm Order</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
