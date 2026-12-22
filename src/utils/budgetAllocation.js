/**
 * Configurable meal-type-based budget profiles & preference-weighted allocation
 * utilities for ComboCrew.
 *
 * IMPORTANT:
 * - Budget profiles and weights are strictly recommendation guidelines.
 * - Actual restaurant menu prices and combo prices are NEVER modified by
 *   meal type, budget level, member count, or allocation weights.
 */

export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner'];
export const BUDGET_LEVELS = ['Low', 'Medium', 'High', 'Premium'];

// Preserved legacy presets (kept exported for backwards compatibility)
export const COMMON_BUDGET_LEVELS = [600, 1200, 1800, 2400];

/**
 * Configurable per-person target ranges (INR) by Meal Type and Budget Level.
 * Midpoint is used transparently as the base per-person target when computing
 * the group base budget: Base Budget = memberCount × midpoint.
 */
export const MEAL_BUDGET_PROFILES = {
  Breakfast: {
    Low: { min: 60, max: 100, label: 'Low', hint: 'Light tiffin favorites' },
    Medium: { min: 100, max: 150, label: 'Medium', hint: 'Classic morning combo' },
    High: { min: 150, max: 220, label: 'High', hint: 'Hearty breakfast spread' },
    Premium: { min: 220, max: 300, label: 'Premium', hint: 'Full special breakfast' },
  },
  Lunch: {
    Low: { min: 100, max: 160, label: 'Low', hint: 'Simple rice & meals' },
    Medium: { min: 160, max: 230, label: 'Medium', hint: 'Balanced lunch options' },
    High: { min: 230, max: 350, label: 'High', hint: 'Biryani & special meals' },
    Premium: { min: 350, max: 500, label: 'Premium', hint: 'Feast-style group lunch' },
  },
  Dinner: {
    Low: { min: 80, max: 140, label: 'Low', hint: 'Easy evening tiffin' },
    Medium: { min: 140, max: 220, label: 'Medium', hint: 'Parotta, dosa & rice' },
    High: { min: 220, max: 320, label: 'High', hint: 'Rich dinner varieties' },
    Premium: { min: 320, max: 450, label: 'Premium', hint: 'Celebration dinner' },
  },
};

/**
 * Configurable preference-based allocation weights per meal type.
 * Can be adjusted easily without modifying UI components.
 */
export const MEAL_ALLOCATION_WEIGHTS = {
  Breakfast: {
    Veg: 1.0,
    'Non-Veg': 1.15,
    Flexible: 1.08,
  },
  Lunch: {
    Veg: 1.0,
    'Non-Veg': 1.25,
    Flexible: 1.12,
  },
  Dinner: {
    Veg: 1.0,
    'Non-Veg': 1.2,
    Flexible: 1.1,
  },
};

// Default weight export for backward compatibility
export const BUDGET_ALLOCATION_WEIGHTS = MEAL_ALLOCATION_WEIGHTS.Lunch;

export function normalizeMealType(value) {
  const clean = String(value || '').trim().toLowerCase();
  if (clean === 'breakfast') return 'Breakfast';
  if (clean === 'dinner') return 'Dinner';
  return 'Lunch';
}

export function normalizeBudgetLevel(value) {
  const clean = String(value || '').trim().toLowerCase();
  if (clean === 'low') return 'Low';
  if (clean === 'high') return 'High';
  if (clean === 'premium') return 'Premium';
  return 'Medium';
}

export function normalizeDietaryPreference(value) {
  const lower = String(value || '').trim().toLowerCase();
  if (lower === 'non-veg' || lower === 'nonveg') return 'Non-Veg';
  if (lower === 'flexible') return 'Flexible';
  return 'Veg';
}

export function getBudgetProfile(mealType = 'Lunch', budgetLevel = 'Medium') {
  const meal = normalizeMealType(mealType);
  const level = normalizeBudgetLevel(budgetLevel);
  const range = MEAL_BUDGET_PROFILES[meal][level];
  const midpoint = Math.round((range.min + range.max) / 2);
  return {
    mealType: meal,
    budgetLevel: level,
    minPerPerson: range.min,
    maxPerPerson: range.max,
    midpointPerPerson: midpoint,
    hint: range.hint,
    rangeLabel: `₹${range.min}–₹${range.max}`,
  };
}

/**
 * Compute base group target budget from meal type, budget level, and group size.
 */
export function calculateMealBaseBudget(
  mealType = 'Lunch',
  budgetLevel = 'Medium',
  memberCount = 4
) {
  const profile = getBudgetProfile(mealType, budgetLevel);
  const count = Math.max(1, Number(memberCount) || 1);
  return {
    ...profile,
    memberCount: count,
    minGroupBudget: profile.minPerPerson * count,
    maxGroupBudget: profile.maxPerPerson * count,
    baseGroupBudget: profile.midpointPerPerson * count,
  };
}

export function getAllocationWeight(
  dietaryPreference,
  weightsOrMeal = BUDGET_ALLOCATION_WEIGHTS
) {
  const normalized = normalizeDietaryPreference(dietaryPreference);
  const weightsMap =
    typeof weightsOrMeal === 'string'
      ? MEAL_ALLOCATION_WEIGHTS[normalizeMealType(weightsOrMeal)]
      : weightsOrMeal || BUDGET_ALLOCATION_WEIGHTS;
  const weight = Number(weightsMap[normalized]);
  return Number.isFinite(weight) && weight > 0 ? weight : 1.0;
}

/**
 * Proportionally allocate a common base budget across members based on
 * meal-aware food preference weights:
 *   Individual Allocation = (Base Budget × Individual Weight) / Total Member Weights
 *
 * Uses largest-remainder rounding so displayed integer allocations always
 * add up exactly to Base Budget.
 */
export function calculateBudgetAllocation(
  members = [],
  commonGroupBudget = 0,
  weightsOrMeal = BUDGET_ALLOCATION_WEIGHTS
) {
  const budget = Math.max(0, Math.round(Number(commonGroupBudget) || 0));

  if (!Array.isArray(members) || members.length === 0 || budget === 0) {
    return {
      totalBudget: budget,
      totalAllocated: 0,
      totalWeight: 0,
      members: Array.isArray(members)
        ? members.map((m) => ({
            ...m,
            allocationWeight: getAllocationWeight(
              m.dietaryPreference || m.dietary,
              weightsOrMeal
            ),
            allocatedBudget: 0,
          }))
        : [],
      vegMembers: [],
      nonVegMembers: [],
      vegTotal: 0,
      nonVegTotal: 0,
    };
  }

  const weighted = members.map((m, idx) => {
    const normalizedPref = normalizeDietaryPreference(
      m.dietaryPreference || m.dietary
    );
    const allocationWeight = getAllocationWeight(normalizedPref, weightsOrMeal);
    return {
      ...m,
      _idx: idx,
      _pref: normalizedPref,
      allocationWeight,
    };
  });

  const totalWeight = weighted.reduce((sum, m) => sum + m.allocationWeight, 0);

  const exactShares = weighted.map((m) => {
    const exact = (budget * m.allocationWeight) / totalWeight;
    const floored = Math.floor(exact);
    return {
      ...m,
      floored,
      remainder: exact - floored,
    };
  });

  const floorSum = exactShares.reduce((sum, m) => sum + m.floored, 0);
  const remaining = budget - floorSum;

  const rankedByRemainder = [...exactShares].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a._idx - b._idx;
  });

  const bonusMap = new Map();
  for (let i = 0; i < remaining; i += 1) {
    const target = rankedByRemainder[i % rankedByRemainder.length];
    bonusMap.set(target._idx, (bonusMap.get(target._idx) || 0) + 1);
  }

  const allocatedMembers = exactShares.map((m) => {
    const allocatedBudget = m.floored + (bonusMap.get(m._idx) || 0);
    const {
      _idx,
      _pref,
      floored: _floored,
      remainder: _remainder,
      ...cleanMember
    } = m;
    return {
      ...cleanMember,
      dietaryPreference: _pref,
      allocationWeight: m.allocationWeight,
      allocatedBudget,
    };
  });

  const vegMembers = [];
  const nonVegMembers = [];
  let vegTotal = 0;
  let nonVegTotal = 0;

  allocatedMembers.forEach((m) => {
    if (m.dietaryPreference === 'Non-Veg') {
      nonVegMembers.push(m);
      nonVegTotal += m.allocatedBudget;
    } else {
      vegMembers.push(m);
      vegTotal += m.allocatedBudget;
    }
  });

  const totalAllocated = allocatedMembers.reduce(
    (sum, m) => sum + m.allocatedBudget,
    0
  );

  return {
    totalBudget: budget,
    totalAllocated,
    totalWeight: Math.round(totalWeight * 100) / 100,
    members: allocatedMembers,
    vegMembers,
    nonVegMembers,
    vegTotal,
    nonVegTotal,
  };
}

/**
 * Convenience helper combining meal profile lookup + preference-weighted allocation.
 */
export function calculateMealBudgetPlan(
  members = [],
  mealType = 'Lunch',
  budgetLevel = 'Medium'
) {
  const safeMeal = normalizeMealType(mealType);
  const safeLevel = normalizeBudgetLevel(budgetLevel);
  const base = calculateMealBaseBudget(
    safeMeal,
    safeLevel,
    Array.isArray(members) ? members.length : 0
  );
  const allocation = calculateBudgetAllocation(
    members,
    base.baseGroupBudget,
    safeMeal
  );
  return {
    ...base,
    ...allocation,
  };
}
