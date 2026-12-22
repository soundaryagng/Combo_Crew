import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Leaf,
  Loader2,
  Minus,
  Moon,
  Plus,
  Sun,
  Sunrise,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import { useCombo } from '../context/ComboContext';
import {
  BUDGET_LEVELS,
  MEAL_TYPES,
  calculateMealBaseBudget,
  calculateMealBudgetPlan,
  normalizeBudgetLevel,
  normalizeMealType,
} from '../utils/budgetAllocation';

const QUICK_SIZES = [2, 3, 4, 5, 6];
const MIN_MEMBERS = 2;
const MAX_MEMBERS = 12;

const MEAL_CARD_META = {
  Breakfast: {
    icon: Sunrise,
    tagline: 'Idli, dosa, pongal & morning tiffin',
  },
  Lunch: {
    icon: Sun,
    tagline: 'Meals, biryani & variety rice',
  },
  Dinner: {
    icon: Moon,
    tagline: 'Parotta, dosa, fried rice & specials',
  },
};

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

function buildMembersFromCounts(vegCount, nonVegCount, creatorName) {
  const safeVeg = Math.max(0, Number(vegCount) || 0);
  const safeNonVeg = Math.max(0, Number(nonVegCount) || 0);
  const cleanCreator = String(creatorName || '').trim() || 'Group Creator';
  const members = [];

  for (let i = 0; i < safeVeg; i += 1) {
    const isCreator = members.length === 0;
    members.push({
      id: `veg-member-${i + 1}`,
      name: isCreator ? cleanCreator : `Veg Member ${i + 1}`,
      dietaryPreference: 'Veg',
      dietary: 'veg',
      categories: [],
      preferredMainDishes: [],
      spice: 'Medium',
      allergies: [],
      excludedIngredients: [],
    });
  }

  for (let i = 0; i < safeNonVeg; i += 1) {
    const isCreator = members.length === 0;
    members.push({
      id: `nonveg-member-${i + 1}`,
      name: isCreator ? cleanCreator : `Non-Veg Member ${i + 1}`,
      dietaryPreference: 'Non-Veg',
      dietary: 'non-veg',
      categories: [],
      preferredMainDishes: [],
      spice: 'Medium',
      allergies: [],
      excludedIngredients: [],
    });
  }

  return members;
}

export default function GroupSetupPage() {
  const {
    groupId,
    groupConfig,
    isOrderLocked,
    loading,
    createGroupOnBackend,
    clearGroupSession,
  } = useCombo();
  const navigate = useNavigate();

  const initialTotal =
    groupId && groupConfig.memberCount
      ? Math.max(MIN_MEMBERS, Math.min(MAX_MEMBERS, groupConfig.memberCount))
      : 5;

  const initialVeg = groupId
    ? Math.max(0, Math.min(initialTotal, Number(groupConfig.vegCount ?? 0)))
    : 2;

  const initialNonVeg = groupId
    ? Math.max(
        0,
        Math.min(
          initialTotal,
          Number(groupConfig.nonVegCount ?? initialTotal - initialVeg)
        )
      )
    : initialTotal - initialVeg;

  const [groupName, setGroupName] = useState(() =>
    groupId ? groupConfig.groupName || '' : ''
  );
  const [createdBy, setCreatedBy] = useState(() =>
    groupId ? groupConfig.createdBy || '' : ''
  );
  const [mealType, setMealType] = useState(() =>
    groupId ? normalizeMealType(groupConfig.mealTime) : 'Lunch'
  );
  const [budgetLevel, setBudgetLevel] = useState(() =>
    groupId ? normalizeBudgetLevel(groupConfig.budgetLevel) : 'Medium'
  );
  const [totalMembers, setTotalMembers] = useState(initialTotal);
  const [vegCount, setVegCount] = useState(initialVeg);
  const [nonVegCount, setNonVegCount] = useState(
    initialVeg + initialNonVeg === initialTotal
      ? initialNonVeg
      : Math.max(0, initialTotal - initialVeg)
  );

  const [errors, setErrors] = useState({});
  const [formNotice, setFormNotice] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const dietarySum = vegCount + nonVegCount;
  const countsMatch = dietarySum === totalMembers;

  const groupDietaryMode =
    countsMatch && nonVegCount === 0
      ? 'veg'
      : countsMatch && vegCount === 0
      ? 'non-veg'
      : 'mixed';

  // Dynamic meal-based budget options
  const budgetOptions = useMemo(
    () =>
      BUDGET_LEVELS.map((level) =>
        calculateMealBaseBudget(mealType, level, totalMembers)
      ),
    [mealType, totalMembers]
  );

  // Live meal-aware budget plan based strictly on group Veg / Non-Veg counts
  const plan = useMemo(() => {
    const safeVeg = countsMatch ? vegCount : Math.max(0, Math.min(totalMembers, vegCount));
    const safeNonVeg = countsMatch ? nonVegCount : Math.max(0, totalMembers - safeVeg);
    const virtualMembers = buildMembersFromCounts(safeVeg, safeNonVeg, createdBy);
    return calculateMealBudgetPlan(virtualMembers, mealType, budgetLevel);
  }, [vegCount, nonVegCount, totalMembers, countsMatch, createdBy, mealType, budgetLevel]);

  const handleTotalMembersChange = (nextCount) => {
    const clamped = Math.max(MIN_MEMBERS, Math.min(MAX_MEMBERS, Number(nextCount) || MIN_MEMBERS));
    setTotalMembers(clamped);

    // Keep counts synced automatically while preserving the existing Veg/Non-Veg mode
    if (groupDietaryMode === 'veg') {
      setVegCount(clamped);
      setNonVegCount(0);
    } else if (groupDietaryMode === 'non-veg') {
      setVegCount(0);
      setNonVegCount(clamped);
    } else {
      const nextVeg = Math.max(0, Math.min(clamped, vegCount));
      setVegCount(nextVeg);
      setNonVegCount(clamped - nextVeg);
    }

    setErrors((prev) => ({ ...prev, totalMembers: undefined, dietaryCounts: undefined }));
    setFormNotice('');
  };

  const handleDietaryPreset = (preset) => {
    if (preset === 'veg') {
      setVegCount(totalMembers);
      setNonVegCount(0);
    } else if (preset === 'non-veg') {
      setVegCount(0);
      setNonVegCount(totalMembers);
    } else {
      const splitVeg = Math.max(1, Math.floor(totalMembers / 2));
      setVegCount(splitVeg);
      setNonVegCount(totalMembers - splitVeg);
    }
    setErrors((prev) => ({ ...prev, dietaryCounts: undefined }));
    setFormNotice('');
  };

  const handleVegCountInput = (rawValue) => {
    const parsed = rawValue === '' ? 0 : parseInt(rawValue, 10);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(0, Math.min(MAX_MEMBERS, parsed));
    setVegCount(clamped);
    setErrors((prev) => ({ ...prev, dietaryCounts: undefined }));
    setFormNotice('');
  };

  const handleNonVegCountInput = (rawValue) => {
    const parsed = rawValue === '' ? 0 : parseInt(rawValue, 10);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(0, Math.min(MAX_MEMBERS, parsed));
    setNonVegCount(clamped);
    setErrors((prev) => ({ ...prev, dietaryCounts: undefined }));
    setFormNotice('');
  };

  const handleVegStep = (delta) => {
    const next = Math.max(0, Math.min(totalMembers, vegCount + delta));
    setVegCount(next);
    // Convenience: stepping adjusts companion count so total stays balanced
    setNonVegCount(totalMembers - next);
    setErrors((prev) => ({ ...prev, dietaryCounts: undefined }));
    setFormNotice('');
  };

  const handleNonVegStep = (delta) => {
    const next = Math.max(0, Math.min(totalMembers, nonVegCount + delta));
    setNonVegCount(next);
    setVegCount(totalMembers - next);
    setErrors((prev) => ({ ...prev, dietaryCounts: undefined }));
    setFormNotice('');
  };

  const handleStartFresh = () => {
    clearGroupSession();
    setGroupName('');
    setCreatedBy('');
    setMealType('Lunch');
    setBudgetLevel('Medium');
    setTotalMembers(5);
    setVegCount(2);
    setNonVegCount(3);
    setErrors({});
    setFormNotice('');
    setSuccessMessage('');
  };

  const validate = () => {
    const nextErrors = {};

    if (!groupName.trim() || groupName.trim().length < 2) {
      nextErrors.groupName = 'Please enter a group name (at least 2 characters).';
    }

    if (!createdBy.trim()) {
      nextErrors.createdBy = 'Please enter the creator name.';
    }

    if (!Number.isInteger(totalMembers) || totalMembers < MIN_MEMBERS || totalMembers > MAX_MEMBERS) {
      nextErrors.totalMembers = `Please choose between ${MIN_MEMBERS} and ${MAX_MEMBERS} members.`;
    }

    if (vegCount < 0 || nonVegCount < 0) {
      nextErrors.dietaryCounts = 'Veg and Non-Veg counts cannot be negative.';
    } else if (vegCount + nonVegCount !== totalMembers) {
      nextErrors.dietaryCounts = `Veg count (${vegCount}) + Non-Veg count (${nonVegCount}) = ${
        vegCount + nonVegCount
      }, which must equal total members (${totalMembers}).`;
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleContinue = async (e) => {
    e.preventDefault();
    setFormNotice('');
    setSuccessMessage('');

    if (!validate()) {
      setFormNotice('Please fix the highlighted fields before continuing to Smart Combos.');
      return;
    }

    const generatedMembers = buildMembersFromCounts(vegCount, nonVegCount, createdBy.trim());
    const computedPlan = calculateMealBudgetPlan(generatedMembers, mealType, budgetLevel);

    const groupPreference =
      nonVegCount === 0 ? 'veg' : vegCount === 0 ? 'non-veg' : 'mixed';

    const result = await createGroupOnBackend({
      groupName: groupName.trim(),
      createdBy: createdBy.trim(),
      mealTime: mealType,
      budgetLevel,
      memberCount: totalMembers,
      mealType: groupPreference,
      vegCount,
      nonVegCount,
      flexCount: 0,
      totalBudget: computedPlan.totalBudget,
      members: computedPlan.members.map((m) => ({
        id: m.id,
        name: m.name,
        dietaryPreference: m.dietaryPreference,
        dietary: m.dietaryPreference === 'Non-Veg' ? 'non-veg' : 'veg',
        budget: m.allocatedBudget,
        categories: [],
        preferredMainDishes: [],
        spice: 'Medium',
        allergies: [],
        excludedIngredients: [],
      })),
    });

    if (!result.ok) {
      setFormNotice(
        result.message ||
          'We could not save your group right now. Please check that the backend server and database are running, then try again.'
      );
      return;
    }

    setSuccessMessage('Group saved! Loading complete group combos...');
    navigate('/combos');
  };

  const vegPercent =
    totalMembers > 0 && countsMatch ? Math.round((vegCount / totalMembers) * 100) : 0;
  const nonVegPercent = countsMatch ? 100 - vegPercent : 0;

  return (
    <div className="bg-[#FFFBF5] min-h-[calc(100vh-140px)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
        {/* Page Heading */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs font-bold uppercase tracking-widest text-[#FC8019]">
              Step 1 of 3 – Group Setup
            </p>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-1.5 w-8 rounded-full bg-[#FC8019]" />
              <span className="h-1.5 w-4 rounded-full bg-[#EAE0D5]" />
              <span className="h-1.5 w-4 rounded-full bg-[#EAE0D5]" />
            </div>
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#1C1C1E] tracking-tight">
            Set Up Your Group
          </h1>
          <p className="text-sm sm:text-base text-[#6B7280] max-w-2xl">
            Enter your group size, Veg &amp; Non-Veg counts, meal type, and budget. ComboCrew instantly recommends complete group food combos from one restaurant—no individual dish picking required.
          </p>
        </div>

        {/* Saved Group Notice */}
        {groupId && (
          <div className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm ${
            isOrderLocked
              ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
              : 'bg-[#E7F7F2] border-[#B6E6D6] text-[#0F8A65]'
          }`}>
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isOrderLocked ? (
                  <>
                    Previous order for <strong>{groupConfig.groupName}</strong> is confirmed and locked. Creating a group below starts a new order.
                  </>
                ) : (
                  <>
                    Active group: <strong>{groupConfig.groupName}</strong> ({groupConfig.memberCount} members ·{' '}
                    {groupConfig.vegCount} Veg, {groupConfig.nonVegCount} Non-Veg)
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to={isOrderLocked ? '/order-confirmed' : '/combos'}
                className={`px-4 py-1.5 rounded-full text-white text-xs font-bold transition-colors ${
                  isOrderLocked
                    ? 'bg-[#92400E] hover:bg-[#78350F]'
                    : 'bg-[#0F8A65] hover:bg-[#0B6F51]'
                }`}
              >
                {isOrderLocked ? 'View Confirmed Order' : 'Go to Smart Combos'}
              </Link>
              <button
                type="button"
                onClick={handleStartFresh}
                className="px-3.5 py-1.5 rounded-full bg-white border border-[#B6E6D6] text-[#1C1C1E] text-xs font-bold hover:bg-[#FFFBF7] transition-colors cursor-pointer"
              >
                Start Fresh
              </button>
            </div>
          </div>
        )}

        {/* Feedback Notices */}
        {formNotice && (
          <div className="rounded-2xl p-4 bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2.5 text-sm text-[#B91C1C] font-medium">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{formNotice}</span>
          </div>
        )}

        {successMessage && (
          <div className="rounded-2xl p-4 bg-[#E7F7F2] border border-[#B6E6D6] flex items-center gap-2.5 text-sm text-[#0F8A65] font-semibold">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Main Two-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left: Group Setup Form */}
          <form
            onSubmit={handleContinue}
            noValidate
            className="lg:col-span-8 bg-white rounded-3xl p-6 sm:p-8 border border-[#EFE6DC] shadow-sm space-y-8"
          >
            {/* 1. Group Name & Creator Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="groupName"
                  className="block font-display font-bold text-sm text-[#1C1C1E] mb-2"
                >
                  Group Name
                </label>
                <input
                  id="groupName"
                  type="text"
                  value={groupName}
                  onChange={(e) => {
                    setGroupName(e.target.value);
                    setErrors((prev) => ({ ...prev, groupName: undefined }));
                    setFormNotice('');
                  }}
                  placeholder="Example: CSE Foodies"
                  className={`w-full px-4 py-3 rounded-2xl border bg-[#FFFBF7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FC8019]/35 focus:border-[#FC8019] text-sm font-medium text-[#1C1C1E] placeholder:text-gray-400 transition-colors ${
                    errors.groupName ? 'border-[#E11D48]' : 'border-[#E5D8CA]'
                  }`}
                />
                {errors.groupName && (
                  <p className="mt-1.5 text-xs text-[#D9381E] flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.groupName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="createdBy"
                  className="block font-display font-bold text-sm text-[#1C1C1E] mb-2"
                >
                  Creator Name
                </label>
                <input
                  id="createdBy"
                  type="text"
                  value={createdBy}
                  onChange={(e) => {
                    setCreatedBy(e.target.value);
                    setErrors((prev) => ({ ...prev, createdBy: undefined }));
                    setFormNotice('');
                  }}
                  placeholder="Enter your name"
                  className={`w-full px-4 py-3 rounded-2xl border bg-[#FFFBF7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FC8019]/35 focus:border-[#FC8019] text-sm font-medium text-[#1C1C1E] placeholder:text-gray-400 transition-colors ${
                    errors.createdBy ? 'border-[#E11D48]' : 'border-[#E5D8CA]'
                  }`}
                />
                {errors.createdBy && (
                  <p className="mt-1.5 text-xs text-[#D9381E] flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.createdBy}
                  </p>
                )}
              </div>
            </div>

            {/* 2. Total Members */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-display font-bold text-sm text-[#1C1C1E]">
                  Total Members
                </label>
                <span className="px-3 py-1 rounded-full bg-[#FFF3E8] text-[#C85600] text-xs font-bold tabular-nums">
                  {totalMembers} Members
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {QUICK_SIZES.map((size) => {
                  const active = totalMembers === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => handleTotalMembersChange(size)}
                      className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-all cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#FC8019] border-[#FC8019] text-white shadow-sm'
                          : 'bg-[#FFFBF7] border-[#E5D8CA] text-[#1C1C1E] hover:border-[#FC8019]/60 hover:bg-[#FFF3E8]'
                      }`}
                    >
                      {size} Members
                    </button>
                  );
                })}

                <div className="flex items-center gap-1.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => handleTotalMembersChange(totalMembers - 1)}
                    disabled={totalMembers <= MIN_MEMBERS}
                    className="w-9 h-9 rounded-full border border-[#E5D8CA] bg-[#FFFBF7] hover:bg-[#FFF3E8] disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                    aria-label="Decrease total members"
                  >
                    <Minus className="w-4 h-4 text-[#1C1C1E]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTotalMembersChange(totalMembers + 1)}
                    disabled={totalMembers >= MAX_MEMBERS}
                    className="w-9 h-9 rounded-full border border-[#E5D8CA] bg-[#FFFBF7] hover:bg-[#FFF3E8] disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                    aria-label="Increase total members"
                  >
                    <Plus className="w-4 h-4 text-[#1C1C1E]" />
                  </button>
                </div>
              </div>

              {errors.totalMembers && (
                <p className="text-xs text-[#D9381E] flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.totalMembers}
                </p>
              )}
            </div>

            {/* 3. Veg & Non-Veg Member Counts */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="font-display font-bold text-sm text-[#1C1C1E]">
                    Veg &amp; Non-Veg Member Split
                  </label>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Veg count + Non-Veg count must equal total members ({totalMembers}).
                  </p>
                </div>

                {/* Quick dietary presets */}
                <div className="flex items-center gap-1.5 bg-[#FFF7EE] p-1 rounded-full border border-[#F0E4D7]">
                  {[
                    { id: 'veg', label: 'All Veg' },
                    { id: 'mixed', label: 'Mixed' },
                    { id: 'non-veg', label: 'All Non-Veg' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleDietaryPreset(opt.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                        groupDietaryMode === opt.id
                          ? 'bg-[#1C1C1E] text-white shadow-sm'
                          : 'text-[#6B7280] hover:text-[#1C1C1E]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Veg Count Card */}
                <div
                  className={`rounded-2xl p-4 border-2 transition-colors ${
                    vegCount > 0
                      ? 'bg-[#F3FCF9] border-[#0F8A65]/40'
                      : 'bg-[#FFFBF7] border-[#EFE6DC]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-[#E7F7F2] text-[#0F8A65] flex items-center justify-center">
                        <Leaf className="w-4 h-4" />
                      </div>
                      <div>
                        <label
                          htmlFor="vegCountInput"
                          className="font-display font-bold text-sm text-[#0F8A65] block leading-tight"
                        >
                          Veg Members
                        </label>
                        <span className="text-[11px] text-[#6B7280]">Pure vegetarian items</span>
                      </div>
                    </div>
                    <span className="w-3 h-3 rounded-sm border-2 border-[#0F8A65] flex items-center justify-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0F8A65]" />
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleVegStep(-1)}
                      disabled={vegCount <= 0}
                      aria-label="Decrease Veg members"
                      className="w-10 h-10 rounded-xl bg-white border border-[#CBECE0] hover:bg-[#E7F7F2] disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Minus className="w-4 h-4 text-[#0F8A65]" />
                    </button>
                    <input
                      id="vegCountInput"
                      type="number"
                      min={0}
                      max={MAX_MEMBERS}
                      value={vegCount}
                      onChange={(e) => handleVegCountInput(e.target.value)}
                      className="w-20 text-center font-display font-extrabold text-2xl text-[#0F8A65] bg-white border border-[#CBECE0] rounded-xl py-1.5 focus:outline-none focus:ring-2 focus:ring-[#0F8A65]/30 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleVegStep(1)}
                      disabled={vegCount >= totalMembers}
                      aria-label="Increase Veg members"
                      className="w-10 h-10 rounded-xl bg-white border border-[#CBECE0] hover:bg-[#E7F7F2] disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Plus className="w-4 h-4 text-[#0F8A65]" />
                    </button>
                  </div>
                </div>

                {/* Non-Veg Count Card */}
                <div
                  className={`rounded-2xl p-4 border-2 transition-colors ${
                    nonVegCount > 0
                      ? 'bg-[#FFF5F3] border-[#D9381E]/40'
                      : 'bg-[#FFFBF7] border-[#EFE6DC]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-[#FCECE9] text-[#D9381E] flex items-center justify-center">
                        <Utensils className="w-4 h-4" />
                      </div>
                      <div>
                        <label
                          htmlFor="nonVegCountInput"
                          className="font-display font-bold text-sm text-[#D9381E] block leading-tight"
                        >
                          Non-Veg Members
                        </label>
                        <span className="text-[11px] text-[#6B7280]">Egg, chicken, mutton &amp; fish</span>
                      </div>
                    </div>
                    <span className="w-3 h-3 rounded-sm border-2 border-[#D9381E] flex items-center justify-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#D9381E]" />
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleNonVegStep(-1)}
                      disabled={nonVegCount <= 0}
                      aria-label="Decrease Non-Veg members"
                      className="w-10 h-10 rounded-xl bg-white border border-[#F5D2CA] hover:bg-[#FCECE9] disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Minus className="w-4 h-4 text-[#D9381E]" />
                    </button>
                    <input
                      id="nonVegCountInput"
                      type="number"
                      min={0}
                      max={MAX_MEMBERS}
                      value={nonVegCount}
                      onChange={(e) => handleNonVegCountInput(e.target.value)}
                      className="w-20 text-center font-display font-extrabold text-2xl text-[#D9381E] bg-white border border-[#F5D2CA] rounded-xl py-1.5 focus:outline-none focus:ring-2 focus:ring-[#D9381E]/30 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleNonVegStep(1)}
                      disabled={nonVegCount >= totalMembers}
                      aria-label="Increase Non-Veg members"
                      className="w-10 h-10 rounded-xl bg-white border border-[#F5D2CA] hover:bg-[#FCECE9] disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Plus className="w-4 h-4 text-[#D9381E]" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Ratio Bar & Count Validation Status */}
              {countsMatch ? (
                <div className="space-y-2">
                  <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#EFE6DC] flex">
                    {vegPercent > 0 && (
                      <div
                        className="h-full bg-[#0F8A65] transition-all duration-300"
                        style={{ width: `${vegPercent}%` }}
                      />
                    )}
                    {nonVegPercent > 0 && (
                      <div
                        className="h-full bg-[#D9381E] transition-all duration-300"
                        style={{ width: `${nonVegPercent}%` }}
                      />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#0F8A65] flex items-center gap-1.5 tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {vegCount} Veg + {nonVegCount} Non-Veg = {totalMembers} Total Members — Ready for complete group combos!
                    </span>
                  </p>
                </div>
              ) : (
                <div className="rounded-xl px-3.5 py-2.5 bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C] flex items-center gap-2 tabular-nums">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {errors.dietaryCounts ||
                      `Veg (${vegCount}) + Non-Veg (${nonVegCount}) = ${dietarySum}. Please match Total Members (${totalMembers}).`}
                  </span>
                </div>
              )}
            </div>

            {/* 4. Meal Type Selection (Breakfast / Lunch / Dinner) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-display font-bold text-sm text-[#1C1C1E]">
                  Select Meal Type
                </label>
                <span className="text-xs text-[#6B7280]">
                  Filters real Tamil Nadu menu items for this meal
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {MEAL_TYPES.map((meal) => {
                  const meta = MEAL_CARD_META[meal];
                  const Icon = meta.icon;
                  const active = mealType === meal;
                  const preview = calculateMealBaseBudget(meal, budgetLevel, 1);

                  return (
                    <button
                      key={meal}
                      type="button"
                      onClick={() => setMealType(meal)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FFF3E8] border-[#FC8019] shadow-sm ring-1 ring-[#FC8019]/30'
                          : 'bg-[#FFFBF7] border-[#EFE6DC] hover:border-[#FC8019]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2.5">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                            active
                              ? 'bg-[#FC8019] text-white'
                              : 'bg-white border border-[#EFE6DC] text-[#FC8019]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-[11px] font-bold text-[#C85600] tabular-nums">
                          {preview.rangeLabel}
                        </span>
                      </div>
                      <p className="font-display font-bold text-sm text-[#1C1C1E]">
                        {meal}
                      </p>
                      <p className="text-xs text-[#6B7280] mt-0.5">{meta.tagline}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Budget Level (Low / Medium / High / Premium) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-display font-bold text-sm text-[#1C1C1E] flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#FC8019]" />
                  <span>Common Budget Level ({mealType})</span>
                </label>
                <span className="text-xs text-[#6B7280] tabular-nums">
                  {plan.rangeLabel} / person target
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {budgetOptions.map((opt) => {
                  const active = budgetLevel === opt.budgetLevel;
                  return (
                    <button
                      key={opt.budgetLevel}
                      type="button"
                      onClick={() => setBudgetLevel(opt.budgetLevel)}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#FFF3E8] border-[#FC8019] shadow-sm ring-1 ring-[#FC8019]/30'
                          : 'bg-[#FFFBF7] border-[#EFE6DC] hover:border-[#FC8019]/50'
                      }`}
                    >
                      <p
                        className={`font-display font-extrabold text-sm ${
                          active ? 'text-[#C85600]' : 'text-[#1C1C1E]'
                        }`}
                      >
                        {opt.budgetLevel}
                      </p>
                      <p className="font-display font-bold text-xs text-[#1C1C1E] mt-1">
                        {opt.rangeLabel}
                      </p>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">
                        Est. {formatINR(opt.baseGroupBudget)} group
                      </p>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-[#6B7280]">
                Target budget guides combo status only—actual restaurant menu prices are never changed.
              </p>
            </div>

            {/* Primary CTA */}
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#F2EAE1]">
              <p className="text-xs text-[#6B7280]">
                Next: Browse complete group combos for all{' '}
                <strong className="text-[#1C1C1E] tabular-nums">{totalMembers}</strong> members.
              </p>
              <button
                type="submit"
                disabled={loading.saving}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] disabled:opacity-60 text-white font-display font-bold text-sm sm:text-base shadow-lg shadow-[#FC8019]/25 hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                {loading.saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Finding Combos...</span>
                  </>
                ) : (
                  <>
                    <span>Continue to Smart Combos</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Right: Live Group Summary */}
          <aside className="lg:col-span-4 bg-white rounded-3xl p-6 border border-[#EFE6DC] shadow-sm space-y-5 lg:sticky lg:top-24">
            <div className="flex items-center gap-3 pb-4 border-b border-[#F2EAE1]">
              <div className="w-10 h-10 rounded-2xl bg-[#FFF3E8] flex items-center justify-center text-[#FC8019] shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">
                  Live Group Summary
                </p>
                <h2 className="font-display font-bold text-lg text-[#1C1C1E] truncate">
                  {groupName.trim() || 'Your Group'}
                </h2>
              </div>
            </div>

            <div className="space-y-2.5 text-sm tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Creator</span>
                <span className="font-semibold text-[#1C1C1E] truncate max-w-[160px]">
                  {createdBy.trim() || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Meal Type</span>
                <span className="font-bold text-[#1C1C1E]">{mealType}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Budget Level</span>
                <span className="font-bold text-[#FC8019]">
                  {budgetLevel} ({plan.rangeLabel})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Total Members</span>
                <span className="font-bold text-[#1C1C1E]">{totalMembers}</span>
              </div>
            </div>

            {/* Veg & Non-Veg Split Summary */}
            <div className="grid grid-cols-2 gap-3 tabular-nums">
              <div className="rounded-2xl p-3.5 bg-[#F3FCF9] border border-[#CBECE0]">
                <p className="text-[11px] font-bold text-[#0F8A65] flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#0F8A65]" />
                  Veg
                </p>
                <p className="font-display font-extrabold text-2xl text-[#0F8A65] mt-1">
                  {vegCount}
                </p>
                <p className="text-[11px] text-[#0F8A65]/80 mt-0.5">
                  Est. {formatINR(plan.vegTotal)}
                </p>
              </div>

              <div className="rounded-2xl p-3.5 bg-[#FFF5F3] border border-[#F5D2CA]">
                <p className="text-[11px] font-bold text-[#D9381E] flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#D9381E]" />
                  Non-Veg
                </p>
                <p className="font-display font-extrabold text-2xl text-[#D9381E] mt-1">
                  {nonVegCount}
                </p>
                <p className="text-[11px] text-[#D9381E]/80 mt-0.5">
                  Est. {formatINR(plan.nonVegTotal)}
                </p>
              </div>
            </div>

            {/* Calculated Group Budget Card */}
            <div className="rounded-2xl p-4 bg-[#1C1C1E] text-white space-y-2 tabular-nums">
              <div className="flex items-center justify-between text-xs text-gray-300">
                <span>Estimated Range</span>
                <span className="font-semibold text-white">
                  {formatINR(plan.minGroupBudget)} – {formatINR(plan.maxGroupBudget)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-white/10">
                <span className="text-xs uppercase tracking-wider font-semibold text-gray-300">
                  Calculated Budget
                </span>
                <span className="font-display font-extrabold text-2xl text-[#FC8019]">
                  {formatINR(plan.totalBudget)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-gray-400">
                <span>Average / Person</span>
                <span>{formatINR(Math.round(plan.totalBudget / Math.max(1, totalMembers)))}</span>
              </div>
            </div>

            <div className="rounded-2xl p-3.5 bg-[#FFF7EE] border border-[#F0E4D7] text-xs text-[#6B7280] leading-relaxed">
              Every recommended combo on the next step includes food for{' '}
              <strong className="text-[#1C1C1E]">
                all {totalMembers} members ({vegCount} Veg{nonVegCount > 0 ? ` + ${nonVegCount} Non-Veg` : ''})
              </strong>{' '}
              from a single restaurant with actual menu prices.
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
