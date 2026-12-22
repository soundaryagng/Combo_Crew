const Group = require('../models/Group');
const Restaurant = require('../models/Restaurant');
const { isValidObjectId } = require('../middleware/validation');
const { attachExplanations } = require('./explanationService');
const { checkStrictDietaryMatch } = require('../utils/dietaryRules');

const SPICE_ORDER = { Mild: 0, Medium: 1, Spicy: 2 };

/**
 * Infer a menu item's spice level if spiceLevel is not explicitly stored.
 */
function resolveItemSpice(item) {
  if (item.spiceLevel && SPICE_ORDER[item.spiceLevel] !== undefined) {
    return item.spiceLevel;
  }
  const text = `${item.itemName || ''} ${item.description || ''}`.toLowerCase();
  if (
    text.includes('spicy') ||
    text.includes('schezwan') ||
    text.includes('chilli') ||
    text.includes('hot') ||
    text.includes('fiery') ||
    text.includes('peri-peri')
  ) {
    return 'Spicy';
  }
  if (
    text.includes('mild') ||
    text.includes('creamy') ||
    text.includes('dal makhani') ||
    text.includes('hummus') ||
    text.includes('alfredo')
  ) {
    return 'Mild';
  }
  return 'Medium';
}

/**
 * Step 1: Validate Group and Selected Restaurant inputs.
 */
function validateGroupAndRestaurant(group, restaurant) {
  const issues = [];

  if (!group) {
    return { valid: false, status: 404, message: 'Group not found.' };
  }

  if (!Array.isArray(group.members) || group.members.length < 2) {
    issues.push('Group must contain at least two members.');
  }

  if (
    typeof group.totalBudget !== 'number' ||
    !Number.isFinite(group.totalBudget) ||
    group.totalBudget <= 0
  ) {
    issues.push('Group budget must be a valid number greater than zero.');
  }

  if (!restaurant) {
    return {
      valid: false,
      status: 404,
      message: issues[0] || 'Selected restaurant was not found.',
    };
  }

  if (!restaurant.isActive) {
    issues.push(`Restaurant "${restaurant.restaurantName}" is currently inactive.`);
  }

  const availableMenu = (restaurant.menu || []).filter(
    (item) => item.available === true
  );
  if (availableMenu.length === 0) {
    issues.push(
      `Restaurant "${restaurant.restaurantName}" has no available menu items right now.`
    );
  }

  if (issues.length > 0) {
    return { valid: false, status: 400, message: issues[0], issues };
  }

  return { valid: true, availableMenu };
}

/**
 * Step 2: Hard Dietary, Availability, Excluded Ingredient, and Allergy Filtering.
 * Returns { eligible: boolean, reason?: string, allergyVerificationRequired: boolean, allergyWarning: string }.
 */
function evaluateItemForMember(item, member) {
  if (item.available !== true) {
    return {
      eligible: false,
      reason: `"${item.itemName}" is unavailable.`,
      allergyVerificationRequired: false,
      allergyWarning: '',
    };
  }

  // Strict two-way dietary rules (Veg->Veg only, Non-Veg->Non-Veg only, UNKNOWN rejected)
  const dietaryCheck = checkStrictDietaryMatch(item, member.dietaryPreference, member.name);
  if (!dietaryCheck.allowed) {
    return {
      eligible: false,
      reason: dietaryCheck.reason,
      allergyVerificationRequired: false,
      allergyWarning: '',
    };
  }

  const itemAllergens = (item.allergens || []).map((a) => String(a).trim().toLowerCase()).filter(Boolean);
  const itemIngredients = (item.ingredients || []).map((i) => String(i).trim().toLowerCase()).filter(Boolean);
  const searchableTerms = [
    ...itemAllergens,
    ...itemIngredients,
    String(item.itemName || '').toLowerCase(),
  ];

  // Hard excluded-ingredient filter
  const excluded = (member.excludedIngredients || [])
    .map((e) => String(e).trim().toLowerCase())
    .filter(Boolean);
  for (const ex of excluded) {
    if (searchableTerms.some((term) => term.includes(ex) || ex.includes(term))) {
      return {
        eligible: false,
        reason: `"${item.itemName}" contains excluded ingredient "${ex}".`,
        allergyVerificationRequired: false,
        allergyWarning: '',
      };
    }
  }

  // Allergy safety: separate from dietary preference; never assume safe by dietaryType alone
  const allergies = (member.allergies || [])
    .map((a) => String(a).trim().toLowerCase())
    .filter(Boolean);

  let allergyVerificationRequired = false;
  let allergyWarning = '';

  if (allergies.length > 0) {
    for (const allergy of allergies) {
      const matched = [...itemAllergens, ...itemIngredients].some(
        (term) => term.includes(allergy) || allergy.includes(term)
      );
      if (matched) {
        return {
          eligible: false,
          reason: `Allergy conflict: "${item.itemName}" contains "${allergy}" for ${member.name}.`,
          allergyVerificationRequired: false,
          allergyWarning: '',
        };
      }
    }

    // Flag if allergen or ingredient info is missing/incomplete
    if (itemAllergens.length === 0 || itemIngredients.length === 0) {
      allergyVerificationRequired = true;
      allergyWarning = `Allergen/ingredient data for "${item.itemName}" is incomplete for ${member.name}'s declared allergies (${member.allergies.join(
        ', '
      )}). Manual verification is required; safety is not guaranteed.`;
    }
  }

  return {
    eligible: true,
    allergyVerificationRequired,
    allergyWarning,
  };
}

/**
 * Step 3: Transparent Preference Scoring Formula (0 to 100).
 * Components:
 * - Dietary alignment: max 25
 * - Preferred category match: max 30
 * - Spice preference match: max 20
 * - Individual budget compatibility: max 25
 * - Missing allergen-metadata penalty (when member has allergies): -15
 */
function scoreItemForMember(item, member, safetyMeta) {
  // 1. Dietary alignment (25)
  let dietaryScore = 22;
  if (member.dietaryPreference === 'Veg') {
    dietaryScore = 25;
  } else if (member.dietaryPreference === 'Non-Veg') {
    dietaryScore = item.dietaryType === 'Non-Veg' ? 25 : 12;
  }

  // 2. Category preference (30)
  const preferredCats = (member.preferredFoodCategories || []).map((c) =>
    String(c).toLowerCase()
  );
  const categoryMatched =
    preferredCats.length > 0 &&
    preferredCats.includes(String(item.category || '').toLowerCase());
  const categoryScore = categoryMatched ? 30 : 8;

  // 3. Spice preference (20)
  const memberSpice = SPICE_ORDER[member.spicePreference] ?? 1;
  const itemSpice = SPICE_ORDER[resolveItemSpice(item)] ?? 1;
  const spiceDiff = Math.abs(memberSpice - itemSpice);
  const spiceScore = spiceDiff === 0 ? 20 : spiceDiff === 1 ? 12 : 4;

  // 4. Individual budget compatibility (25)
  const indivBudget = Number(member.individualBudget || 0);
  let budgetScore = 0;
  if (indivBudget > 0) {
    if (item.price <= indivBudget) {
      budgetScore = 25;
    } else if (item.price <= indivBudget * 1.15) {
      budgetScore = 10;
    }
  }

  const allergenPenalty = safetyMeta.allergyVerificationRequired ? 15 : 0;
  const rawScore = dietaryScore + categoryScore + spiceScore + budgetScore - allergenPenalty;
  const matchScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  return {
    matchScore,
    breakdown: {
      dietaryScore,
      categoryScore,
      spiceScore,
      budgetScore,
      allergenPenalty,
    },
  };
}

/**
 * Compute ranked candidate lists for every member in the group.
 */
function buildMemberCandidateLists(group, availableMenu) {
  const memberCandidates = [];
  const blockedMembers = [];

  group.members.forEach((member) => {
    const eligibleCandidates = [];

    availableMenu.forEach((item) => {
      const safety = evaluateItemForMember(item, member);
      if (!safety.eligible) return;

      const scoring = scoreItemForMember(item, member, safety);
      eligibleCandidates.push({
        item,
        price: item.price,
        matchScore: scoring.matchScore,
        breakdown: scoring.breakdown,
        withinIndividualBudget:
          Number(member.individualBudget || 0) > 0
            ? item.price <= Number(member.individualBudget)
            : true,
        allergyVerificationRequired: safety.allergyVerificationRequired,
        allergyWarning: safety.allergyWarning,
      });
    });

    if (eligibleCandidates.length === 0) {
      blockedMembers.push({
        memberId: member._id ? member._id.toString() : member.name,
        memberName: member.name,
        dietaryPreference: member.dietaryPreference,
        allergies: member.allergies || [],
        excludedIngredients: member.excludedIngredients || [],
      });
    }

    memberCandidates.push({
      member,
      candidates: eligibleCandidates,
    });
  });

  return { memberCandidates, blockedMembers };
}

/**
 * Step 4: Select dishes for a strategy and repair if total exceeds group.totalBudget.
 */
function buildStrategySelection({
  strategyType,
  group,
  memberCandidates,
  excludeSignatureSet = new Set(),
}) {
  const maxBudget = Number(group.totalBudget);
  const usedDishCounts = new Map();

  // Rank candidates per member for the chosen strategy
  const rankedPerMember = memberCandidates.map(({ member, candidates }) => {
    const sorted = [...candidates].sort((a, b) => {
      if (strategyType === 'Budget Saver') {
        if (a.price !== b.price) return a.price - b.price;
        return b.matchScore - a.matchScore;
      }

      if (strategyType === 'Balanced') {
        const aAfford = a.withinIndividualBudget ? 20 : 0;
        const bAfford = b.withinIndividualBudget ? 20 : 0;
        const aPriceNorm = Math.max(0, 30 - a.price / 15);
        const bPriceNorm = Math.max(0, 30 - b.price / 15);
        const aScore = a.matchScore * 0.65 + aAfford + aPriceNorm;
        const bScore = b.matchScore * 0.65 + bAfford + bPriceNorm;
        return bScore - aScore;
      }

      // Preference Match: highest preference score first, breaking ties by individual budget fit
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      if (a.withinIndividualBudget !== b.withinIndividualBudget) {
        return a.withinIndividualBudget ? -1 : 1;
      }
      return a.price - b.price;
    });

    return { member, sorted };
  });

  // Initial pick (favoring dish variety in Balanced & Preference Match)
  const chosenIndices = rankedPerMember.map(({ sorted }) => {
    if (strategyType === 'Budget Saver') {
      const id = String(sorted[0].item._id);
      usedDishCounts.set(id, (usedDishCounts.get(id) || 0) + 1);
      return 0;
    }

    // Look among top 2 near-equal candidates to encourage variety across members
    let pickIdx = 0;
    if (sorted.length > 1) {
      const topId = String(sorted[0].item._id);
      const secondId = String(sorted[1].item._id);
      const scoreDiff = sorted[0].matchScore - sorted[1].matchScore;
      if (
        (usedDishCounts.get(topId) || 0) > 0 &&
        (usedDishCounts.get(secondId) || 0) === 0 &&
        scoreDiff <= 12
      ) {
        pickIdx = 1;
      }
    }
    const chosenId = String(sorted[pickIdx].item._id);
    usedDishCounts.set(chosenId, (usedDishCounts.get(chosenId) || 0) + 1);
    return pickIdx;
  });

  const getCurrentTotal = () =>
    chosenIndices.reduce(
      (sum, idx, mIdx) => sum + rankedPerMember[mIdx].sorted[idx].price,
      0
    );

  // Repair loop if total > group.totalBudget
  let total = getCurrentTotal();
  let safetyCounter = 0;
  while (total > maxBudget && safetyCounter < 100) {
    safetyCounter += 1;
    let bestSwap = null;

    rankedPerMember.forEach(({ sorted }, mIdx) => {
      const currentIdx = chosenIndices[mIdx];
      const currentCand = sorted[currentIdx];

      for (let altIdx = 0; altIdx < sorted.length; altIdx += 1) {
        if (altIdx === currentIdx) continue;
        const alt = sorted[altIdx];
        if (alt.price >= currentCand.price) continue;

        const savings = currentCand.price - alt.price;
        const scoreDrop = Math.max(0, currentCand.matchScore - alt.matchScore);
        // Prefer swaps that save more money with minimal matchScore drop
        const efficiency = savings / (scoreDrop + 1);

        if (!bestSwap || efficiency > bestSwap.efficiency) {
          bestSwap = { mIdx, altIdx, efficiency };
        }
      }
    });

    if (!bestSwap) break;
    chosenIndices[bestSwap.mIdx] = bestSwap.altIdx;
    total = getCurrentTotal();
  }

  // If this exact combination duplicates an already selected strategy, try one valid variation
  const buildSignature = (indices) =>
    indices
      .map((idx, mIdx) => String(rankedPerMember[mIdx].sorted[idx].item._id))
      .join('|');

  if (excludeSignatureSet.has(buildSignature(chosenIndices))) {
    let varied = false;
    for (let mIdx = 0; mIdx < rankedPerMember.length && !varied; mIdx += 1) {
      const { sorted } = rankedPerMember[mIdx];
      const origIdx = chosenIndices[mIdx];
      for (let altIdx = 0; altIdx < sorted.length; altIdx += 1) {
        if (altIdx === origIdx) continue;
        const testIndices = [...chosenIndices];
        testIndices[mIdx] = altIdx;
        const testTotal = testIndices.reduce(
          (sum, i, idx) => sum + rankedPerMember[idx].sorted[i].price,
          0
        );
        if (
          testTotal <= maxBudget &&
          !excludeSignatureSet.has(buildSignature(testIndices))
        ) {
          chosenIndices[mIdx] = altIdx;
          total = testTotal;
          varied = true;
          break;
        }
      }
    }
    if (!varied) {
      return { valid: false, reason: 'Duplicate combination on limited menu.' };
    }
  }

  if (total > maxBudget) {
    return {
      valid: false,
      reason: 'Exceeds group budget even after optimization.',
      minimumPossibleTotal: total,
    };
  }

  // Format aggregated items + memberAssignments
  const itemBuckets = new Map();
  const memberAssignments = [];
  let totalScore = 0;

  chosenIndices.forEach((candIdx, mIdx) => {
    const member = rankedPerMember[mIdx].member;
    const cand = rankedPerMember[mIdx].sorted[candIdx];
    const item = cand.item;
    const itemId = String(item._id);

    totalScore += cand.matchScore;

    if (!itemBuckets.has(itemId)) {
      itemBuckets.set(itemId, {
        menuItemId: item._id,
        itemName: item.itemName,
        category: item.category,
        dietaryType: item.dietaryType,
        quantity: 0,
        unitPrice: item.price,
        subtotal: 0,
        allergens: item.allergens || [],
        allergyVerificationRequired: cand.allergyVerificationRequired,
      });
    }
    const bucket = itemBuckets.get(itemId);
    bucket.quantity += 1;
    bucket.subtotal = Math.round(bucket.quantity * bucket.unitPrice * 100) / 100;
    if (cand.allergyVerificationRequired) {
      bucket.allergyVerificationRequired = true;
    }

    memberAssignments.push({
      memberId: member._id || member.id || null,
      memberName: member.name,
      dietaryPreference: member.dietaryPreference,
      individualBudget: member.individualBudget,
      spicePreference: member.spicePreference,
      menuItemId: item._id,
      itemName: item.itemName,
      category: item.category,
      dietaryType: item.dietaryType,
      unitPrice: item.price,
      withinIndividualBudget: cand.withinIndividualBudget,
      matchScore: cand.matchScore,
      scoreBreakdown: cand.breakdown,
      allergens: item.allergens || [],
      allergyVerificationRequired: cand.allergyVerificationRequired,
      allergyWarning: cand.allergyWarning,
    });
  });

  const roundedTotal = Math.round(total * 100) / 100;
  const pricePerPerson =
    memberAssignments.length > 0
      ? Math.round((roundedTotal / memberAssignments.length) * 100) / 100
      : 0;
  const avgScore =
    memberAssignments.length > 0
      ? Math.round(totalScore / memberAssignments.length)
      : 0;

  return {
    valid: true,
    signature: buildSignature(chosenIndices),
    recommendation: {
      type: strategyType,
      items: Array.from(itemBuckets.values()),
      memberAssignments,
      totalPrice: roundedTotal,
      pricePerPerson,
      remainingBudget: Math.round((maxBudget - roundedTotal) * 100) / 100,
      score: avgScore,
    },
  };
}

/**
 * Pure core generator operating on already-fetched Group and Restaurant docs.
 * Used by both the API service and standalone tests.
 */
async function generateRecommendationsFromDocs(group, restaurant) {
  const validation = validateGroupAndRestaurant(group, restaurant);
  if (!validation.valid) {
    return {
      ok: false,
      status: validation.status,
      message: validation.message,
      diagnostics: { issues: validation.issues || [validation.message] },
    };
  }

  const { memberCandidates, blockedMembers } = buildMemberCandidateLists(
    group,
    validation.availableMenu
  );

  // Scenario: Restaurant has insufficient suitable dishes for 1+ members
  if (blockedMembers.length > 0) {
    const names = blockedMembers.map((m) => m.memberName).join(', ');
    return {
      ok: true,
      recommendations: [],
      diagnostics: {
        feasible: false,
        reason: `No suitable available dishes found at "${restaurant.restaurantName}" for: ${names}.`,
        blockedMembers,
        suggestions: [
          'Choose another restaurant with more dietary or allergen-compatible options.',
          'Review excluded ingredients or unavailable dishes on this menu.',
        ],
      },
    };
  }

  // Compute absolute minimum possible total (cheapest eligible dish per member)
  const minimumPossibleTotal = memberCandidates.reduce((sum, mc) => {
    const cheapest = [...mc.candidates].sort((a, b) => a.price - b.price)[0];
    return sum + cheapest.price;
  }, 0);

  if (minimumPossibleTotal > group.totalBudget) {
    const shortfall =
      Math.round((minimumPossibleTotal - group.totalBudget) * 100) / 100;
    return {
      ok: true,
      recommendations: [],
      diagnostics: {
        feasible: false,
        budgetInsufficient: true,
        reason: `Group budget (₹${group.totalBudget}) is insufficient. The lowest-priced eligible combination at "${restaurant.restaurantName}" totals ₹${minimumPossibleTotal} (short by ₹${shortfall}).`,
        minimumPossibleTotal,
        groupBudget: group.totalBudget,
        shortfall,
        suggestions: [
          `Increase the group budget by at least ₹${shortfall} (to ₹${minimumPossibleTotal}).`,
          'Select a more budget-friendly restaurant.',
        ],
      },
    };
  }

  // Generate Budget Saver first, Preference Match second (ensuring highest match score),
  // and Balanced third (ensuring distinct middle-ground variety), then order cleanly for display.
  const generationOrder = ['Budget Saver', 'Preference Match', 'Balanced'];
  const generatedMap = new Map();
  const usedSignatures = new Set();
  const limitations = [];

  for (const strategyType of generationOrder) {
    const result = buildStrategySelection({
      strategyType,
      group,
      memberCandidates,
      excludeSignatureSet: usedSignatures,
    });

    if (result.valid) {
      usedSignatures.add(result.signature);
      generatedMap.set(strategyType, result.recommendation);
    } else {
      limitations.push(`${strategyType}: ${result.reason}`);
    }
  }

  const recommendations = ['Budget Saver', 'Balanced', 'Preference Match']
    .map((type) => generatedMap.get(type))
    .filter(Boolean);

  const explained = await attachExplanations({
    recommendations,
    group,
    restaurant,
  });

  return {
    ok: true,
    recommendations: explained,
    diagnostics: {
      feasible: explained.length > 0,
      generatedCount: explained.length,
      minimumPossibleTotal,
      limitations:
        explained.length < 3
          ? [
              `Generated ${explained.length} distinct valid combination(s) out of 3 due to menu/budget constraints.`,
              ...limitations,
            ]
          : [],
    },
  };
}

/**
 * Pure customization validator & price recalculator for dish replacement or full recommendation apply.
 */
function customizeAssignmentFromDocs({
  group,
  restaurant,
  memberId,
  menuItemId,
  assignments = null,
}) {
  const validation = validateGroupAndRestaurant(group, restaurant);
  if (!validation.valid) {
    return { ok: false, status: validation.status, message: validation.message };
  }

  // Build mutable map of current member assignments
  const assignmentMap = new Map();
  group.members.forEach((m) => {
    const mId = String(m._id || m.id);
    if (m.assignedDish?.menuItemId) {
      assignmentMap.set(mId, String(m.assignedDish.menuItemId));
    }
  });

  // Apply bulk assignments if provided (e.g. selecting a generated recommendation)
  if (Array.isArray(assignments)) {
    for (const entry of assignments) {
      assignmentMap.set(String(entry.memberId), String(entry.menuItemId));
    }
  }

  // Apply single replacement if provided
  if (memberId && menuItemId) {
    const targetMember = group.members.find(
      (m) => String(m._id || m.id) === String(memberId)
    );
    if (!targetMember) {
      return { ok: false, status: 404, message: 'Target group member not found.' };
    }
    assignmentMap.set(String(memberId), String(menuItemId));
  }

  const updatedAssignments = [];
  const allergenWarnings = [];
  let totalPrice = 0;

  for (const member of group.members) {
    const mId = String(member._id || member.id);
    const chosenItemId = assignmentMap.get(mId);

    if (!chosenItemId) {
      return {
        ok: false,
        status: 400,
        message: `Member "${member.name}" does not have an assigned menu item.`,
      };
    }

    const menuItem = restaurant.menu.find(
      (item) => String(item._id) === String(chosenItemId)
    );
    if (!menuItem) {
      return {
        ok: false,
        status: 400,
        message: `Dish for "${member.name}" does not belong to "${restaurant.restaurantName}". One group order must belong to one restaurant.`,
      };
    }

    const safety = evaluateItemForMember(menuItem, member);
    if (!safety.eligible) {
      return { ok: false, status: 400, message: safety.reason };
    }

    if (safety.allergyWarning) {
      allergenWarnings.push(safety.allergyWarning);
    }

    totalPrice += menuItem.price;
    updatedAssignments.push({
      memberId: member._id || member.id,
      memberName: member.name,
      menuItemId: menuItem._id,
      itemName: menuItem.itemName,
      unitPrice: menuItem.price,
      dietaryType: menuItem.dietaryType,
      allergens: menuItem.allergens || [],
      allergenWarning: safety.allergyWarning,
      withinIndividualBudget:
        Number(member.individualBudget || 0) > 0
          ? menuItem.price <= Number(member.individualBudget)
          : true,
    });
  }

  totalPrice = Math.round(totalPrice * 100) / 100;
  const pricePerPerson =
    group.members.length > 0
      ? Math.round((totalPrice / group.members.length) * 100) / 100
      : 0;

  if (totalPrice > group.totalBudget) {
    const overBy = Math.round((totalPrice - group.totalBudget) * 100) / 100;
    return {
      ok: false,
      status: 400,
      budgetExceeded: true,
      totalPrice,
      pricePerPerson,
      groupBudget: group.totalBudget,
      overBy,
      message: `Budget exceeded: Updated combo total (₹${totalPrice}) exceeds the group budget (₹${group.totalBudget}) by ₹${overBy}.`,
    };
  }

  return {
    ok: true,
    totalPrice,
    pricePerPerson,
    remainingBudget: Math.round((group.totalBudget - totalPrice) * 100) / 100,
    updatedAssignments,
    allergenWarnings,
  };
}

/**
 * DB-backed service: Generate recommendations from MongoDB Group + Restaurant.
 */
async function generateRecommendations({ groupId, restaurantId }) {
  if (!isValidObjectId(groupId)) {
    return { ok: false, status: 400, message: 'Invalid groupId format.' };
  }

  const group = await Group.findById(groupId);
  if (!group) {
    return { ok: false, status: 404, message: 'Group not found.' };
  }

  if (
    group.orderStatus === 'CONFIRMED' ||
    group.editStatus === 'LOCKED' ||
    group.status === 'CONFIRMED'
  ) {
    return {
      ok: false,
      status: 409,
      orderLocked: true,
      message: 'Order is already confirmed and cannot be modified.',
    };
  }

  const targetRestaurantId = restaurantId || group.selectedRestaurant;
  if (!targetRestaurantId) {
    return {
      ok: false,
      status: 400,
      message: 'Please select a restaurant before generating recommendations.',
    };
  }
  if (!isValidObjectId(targetRestaurantId)) {
    return { ok: false, status: 400, message: 'Invalid restaurantId format.' };
  }

  const restaurant = await Restaurant.findById(targetRestaurantId);
  const result = await generateRecommendationsFromDocs(group, restaurant);

  return {
    ...result,
    group,
    restaurant,
  };
}

/**
 * DB-backed service: Validate and save customized dish assignments on the Group.
 */
async function customizeRecommendation({
  groupId,
  restaurantId,
  memberId,
  menuItemId,
  assignments = null,
}) {
  if (!isValidObjectId(groupId)) {
    return { ok: false, status: 400, message: 'Invalid groupId format.' };
  }

  const group = await Group.findById(groupId);
  if (!group) {
    return { ok: false, status: 404, message: 'Group not found.' };
  }

  if (
    group.orderStatus === 'CONFIRMED' ||
    group.editStatus === 'LOCKED' ||
    group.status === 'CONFIRMED'
  ) {
    return {
      ok: false,
      status: 409,
      orderLocked: true,
      message: 'Order is already confirmed and cannot be modified.',
    };
  }

  const targetRestaurantId = restaurantId || group.selectedRestaurant;
  if (!targetRestaurantId || !isValidObjectId(targetRestaurantId)) {
    return {
      ok: false,
      status: 400,
      message: 'A valid restaurantId is required to customize recommendations.',
    };
  }

  const restaurant = await Restaurant.findById(targetRestaurantId);
  if (!restaurant) {
    return { ok: false, status: 404, message: 'Restaurant not found.' };
  }

  const validationResult = customizeAssignmentFromDocs({
    group,
    restaurant,
    memberId,
    menuItemId,
    assignments,
  });

  if (!validationResult.ok) {
    return validationResult;
  }

  // Persist authoritative assignments and totals to MongoDB Group document
  group.selectedRestaurant = restaurant._id;
  group.selectedCombo = null; // Custom smart recommendation configuration
  group.estimatedTotal = validationResult.totalPrice;
  group.status = 'Combo Selected';

  validationResult.updatedAssignments.forEach((entry) => {
    const member = group.members.id(entry.memberId);
    if (member) {
      member.assignedDish = {
        menuItemId: entry.menuItemId,
        itemName: entry.itemName,
        unitPrice: entry.unitPrice,
        dietaryType: entry.dietaryType,
        allergens: entry.allergens,
        allergenWarning: entry.allergenWarning,
      };
    }
  });

  const savedGroup = await group.save();

  return {
    ok: true,
    group: savedGroup,
    restaurant,
    pricing: {
      totalPrice: validationResult.totalPrice,
      pricePerPerson: validationResult.pricePerPerson,
      remainingBudget: validationResult.remainingBudget,
    },
    allergenWarnings: validationResult.allergenWarnings,
  };
}

module.exports = {
  resolveItemSpice,
  validateGroupAndRestaurant,
  evaluateItemForMember,
  scoreItemForMember,
  generateRecommendationsFromDocs,
  customizeAssignmentFromDocs,
  generateRecommendations,
  customizeRecommendation,
};
