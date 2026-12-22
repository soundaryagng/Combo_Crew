/**
 * Complete Group Combo Recommendation Service for ComboCrew.
 *
 * Generates unified, single-restaurant COMPLETE GROUP FOOD COMBOS directly from
 * group-level counts (totalMembers, vegCount, nonVegCount), mealType, and
 * actual MongoDB Restaurant.menu items.
 *
 * Guarantees:
 * - Never invents dishes, prices, restaurants, or availability.
 * - Never modifies actual menu prices based on budget or group size.
 * - Never mixes Veg dishes from one restaurant with Non-Veg dishes from another.
 * - Veg platter strictly uses Veg/Vegan items; Non-Veg platter strictly uses Non-Veg items.
 * - Every complete combo covers ALL group members (vegCount + nonVegCount === totalMembers).
 * - Deduplicates strictly so identical complete combinations are never repeated.
 */

const Group = require('../models/Group');
const Restaurant = require('../models/Restaurant');
const { isValidObjectId } = require('../middleware/validation');
const { classifyDietaryStatus } = require('../utils/dietaryRules');

const MEAL_KEYWORDS = {
  Breakfast: [
    'idli', 'dosa', 'pongal', 'poori', 'puri', 'upma', 'vada', 'omelette',
    'egg', 'kalakki', 'idiyappam', 'appam', 'puttu', 'paniyaram', 'chapati',
    'parotta', 'coffee', 'sambar', 'chutney', 'breakfast',
  ],
  Lunch: [
    'meal', 'biryani', 'rice', 'sadam', 'puliyodarai', 'bowl', 'dal', 'curry',
    'poriyal', 'kootu', 'appalam', 'curd', 'pickle', 'raita', 'brinjal',
    'egg', 'chicken', 'mutton', 'fish', 'paneer', 'buttermilk', 'payasam',
  ],
  Dinner: [
    'parotta', 'kothu', 'chapati', 'dosa', 'idli', 'idiyappam', 'appam',
    'paniyaram', 'fried rice', 'noodle', 'biryani', 'kurma', 'salna', 'raita',
    'egg', 'kalakki', 'omelette', 'chicken', 'paneer', 'naan', 'bowl',
    'burger', 'wrap', 'roll', 'pizza', 'pasta',
  ],
};

const SIDE_KEYWORDS = [
  'side', 'sambar', 'chutney', 'poriyal', 'kootu', 'appalam', 'pickle',
  'curd', 'raita', 'brinjal curry', 'ennai kathirikai', 'kurma', 'salna',
  'kalakki', 'boiled egg', 'medu vada', 'vada', 'fries', 'dip',
];

const DRINK_KEYWORDS = [
  'drink', 'beverage', 'coffee', 'tea', 'buttermilk', 'neermor',
  'lime juice', 'lemon juice', 'rose milk', 'lassi', 'cooler', 'juice', 'boba',
];

const DESSERT_KEYWORDS = [
  'dessert', 'sweet', 'payasam', 'gulab jamun', 'ice cream', 'halwa', 'kesari',
];

const TRADITIONAL_TN_KEYWORDS = [
  'idli', 'dosa', 'pongal', 'veg meals', 'south indian meals', 'sambar rice',
  'curd rice', 'lemon rice', 'parotta', 'kothu', 'biryani', 'poori', 'chapati',
  'fish curry meals', 'fish meals', 'egg dosa', 'omelette',
];

const SIDE_PAIRING_PRIORITIES = [
  {
    match: ['idli', 'dosa', 'pongal', 'appam', 'idiyappam', 'paniyaram', 'upma'],
    vegSides: ['sambar', 'coconut chutney', 'medu vada', 'chutney'],
    nonVegSides: ['kalakki', 'boiled egg', 'omelette', 'egg'],
  },
  {
    match: ['poori'],
    vegSides: ['sambar', 'coconut chutney', 'medu vada'],
    nonVegSides: ['boiled egg', 'kalakki', 'omelette'],
  },
  {
    match: ['veg meals', 'south indian meals', 'meals', 'sambar rice', 'curd rice', 'lemon rice', 'variety rice', 'tomato rice', 'rasam rice', 'fish'],
    vegSides: ['poriyal', 'kootu', 'appalam', 'curd', 'mango pickle', 'sambar'],
    nonVegSides: ['boiled egg', 'fish fry', 'chicken 65', 'chicken fry', 'mutton chukka', 'prawn fry'],
  },
  {
    match: ['biryani'],
    vegSides: ['onion raita', 'raita', 'brinjal curry', 'appalam', 'curd'],
    nonVegSides: ['boiled egg', 'chicken 65', 'chicken fry', 'chicken lollipop', 'mutton chukka'],
  },
  {
    match: ['kothu parotta', 'parotta', 'chapati'],
    vegSides: ['veg kurma', 'kurma', 'salna', 'onion raita', 'raita'],
    nonVegSides: ['kalakki', 'boiled egg', 'omelette', 'chicken 65', 'pepper chicken', 'chicken chukka'],
  },
  {
    match: ['fried rice', 'noodle'],
    vegSides: ['gobi manchurian', 'paneer manchurian', 'gobi 65', 'paneer 65'],
    nonVegSides: ['boiled egg', 'chicken manchurian', 'chicken 65', 'chicken lollipop', 'omelette'],
  },
];

function roundMoney(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

function normalizeMealType(value) {
  const clean = String(value || '').trim().toLowerCase();
  if (clean === 'breakfast') return 'Breakfast';
  if (clean === 'dinner') return 'Dinner';
  return 'Lunch';
}

function normalizeBudgetLevel(value) {
  const clean = String(value || '').trim().toLowerCase();
  if (clean === 'low') return 'Low';
  if (clean === 'high') return 'High';
  if (clean === 'premium') return 'Premium';
  return 'Medium';
}

function isVegItem(item) {
  return classifyDietaryStatus(item) === 'Veg';
}

function isNonVegItem(item) {
  return classifyDietaryStatus(item) === 'Non-Veg';
}

function classifyRole(item) {
  const explicit = String(item?.itemRole || '').trim();
  if (['Main Dish', 'Side Dish', 'Drink', 'Dessert'].includes(explicit)) {
    return explicit;
  }
  const cat = String(item?.category || '').toLowerCase();
  const name = String(item?.itemName || '').toLowerCase();
  const combined = `${name} ${cat}`;

  if (DESSERT_KEYWORDS.some((kw) => combined.includes(kw))) return 'Dessert';
  if (DRINK_KEYWORDS.some((kw) => combined.includes(kw))) return 'Drink';
  if (cat.includes('side dish') || cat.includes('accompaniment')) return 'Side Dish';
  if (SIDE_KEYWORDS.some((kw) => name === kw || (cat.includes('side') && combined.includes(kw)))) {
    return 'Side Dish';
  }
  if (
    [
      'sambar', 'coconut chutney', 'onion raita', 'brinjal curry', 'poriyal',
      'kootu', 'appalam', 'mango pickle', 'curd', 'salna', 'veg kurma',
      'kalakki', 'boiled egg', 'medu vada',
    ].includes(name)
  ) {
    return 'Side Dish';
  }
  return 'Main Dish';
}

function filterMenuForMeal(availableMenu, mealType) {
  const validItems = (availableMenu || []).filter((item) => item && item.available === true);
  if (validItems.length === 0) return { items: [], usedAllDayFallback: false };

  const safeMeal = normalizeMealType(mealType);
  const hasExplicitTags = validItems.some(
    (item) => Array.isArray(item.mealTypes) && item.mealTypes.length > 0
  );

  if (hasExplicitTags) {
    const tagged = validItems.filter(
      (item) =>
        !Array.isArray(item.mealTypes) ||
        item.mealTypes.length === 0 ||
        item.mealTypes.includes(safeMeal) ||
        item.mealTypes.includes('All Day')
    );
    if (tagged.length > 0) {
      return { items: tagged, usedAllDayFallback: false };
    }
  }

  const keywords = MEAL_KEYWORDS[safeMeal] || MEAL_KEYWORDS.Lunch;
  const matched = validItems.filter((item) => {
    const text = `${item.itemName || ''} ${item.category || ''} ${item.description || ''}`.toLowerCase();
    return keywords.some((kw) => text.includes(kw));
  });

  if (matched.length > 0) {
    return { items: matched, usedAllDayFallback: false };
  }

  return { items: validItems, usedAllDayFallback: true };
}

function pickSidesForMain(mainDish, sidePool, isVegSection, maxSides) {
  if (!mainDish || !Array.isArray(sidePool) || sidePool.length === 0 || maxSides <= 0) {
    return [];
  }

  // STRICT dietary separation:
  // - Veg sections strictly receive verified Veg sides only.
  // - Non-Veg sections strictly receive verified Non-Veg sides only (NEVER Veg sides!).
  const eligibleSides = isVegSection ? sidePool.filter(isVegItem) : sidePool.filter(isNonVegItem);
  if (eligibleSides.length === 0) return [];

  const mainName = String(mainDish.itemName || '').toLowerCase();
  const rule = SIDE_PAIRING_PRIORITIES.find((r) =>
    r.match.some((kw) => mainName.includes(kw))
  );
  const priorityKeywords = rule
    ? isVegSection
      ? rule.vegSides
      : rule.nonVegSides
    : [];

  const chosen = [];
  const usedIds = new Set();

  for (const kw of priorityKeywords) {
    if (chosen.length >= maxSides) break;
    const found = eligibleSides.find(
      (s) => !usedIds.has(String(s._id)) && String(s.itemName || '').toLowerCase().includes(kw)
    );
    if (found) {
      chosen.push(found);
      usedIds.add(String(found._id));
    }
  }

  if (chosen.length < maxSides) {
    const fallback = eligibleSides
      .filter((s) => !usedIds.has(String(s._id)))
      .sort((a, b) => Number(a.price) - Number(b.price));
    for (const s of fallback) {
      if (chosen.length >= maxSides) break;
      chosen.push(s);
      usedIds.add(String(s._id));
    }
  }

  return chosen;
}

function buildLineEntry(item, quantity, role) {
  const unitPrice = roundMoney(item.price);
  return {
    menuItemId: String(item._id),
    itemName: item.itemName,
    dietaryType: item.dietaryType,
    category: item.category || '',
    imageUrl: item.imageUrl || '',
    unitPrice,
    quantity,
    subtotal: roundMoney(unitPrice * quantity),
    role,
    allergens: Array.isArray(item.allergens) ? item.allergens : [],
    ingredients: Array.isArray(item.ingredients) ? item.ingredients : [],
    spiceLevel: item.spiceLevel || '',
    allergenWarning: '',
    originalMenuItemId: String(item._id),
    originalItemName: item.itemName,
    originalUnitPrice: unitPrice,
    priceDiff: 0,
    isReplaced: false,
    isAdded: false,
  };
}

function aggregateLines(platters) {
  const map = new Map();
  const add = (line, memberRef) => {
    const key = `${line.menuItemId}::${line.role}`;
    if (!map.has(key)) {
      map.set(key, {
        ...line,
        quantity: 0,
        subtotal: 0,
        memberRefs: [],
      });
    }
    const target = map.get(key);
    target.quantity += Number(line.quantity || 1);
    target.subtotal = roundMoney(target.unitPrice * target.quantity);
    if (memberRef) target.memberRefs.push(memberRef);
  };

  platters.forEach((p) => {
    const ref = { memberId: p.memberId, memberName: p.memberName };
    (p.mainItems || []).forEach((i) => add(i, ref));
    (p.sideItems || []).forEach((i) => add(i, ref));
  });

  return Array.from(map.values());
}

function buildPlatter(member, mainDish, sides) {
  const mainItems = [buildLineEntry(mainDish, 1, 'Main Dish')];
  const sideItems = sides.map((s) => buildLineEntry(s, 1, 'Side Dish'));
  const platterTotal = roundMoney(
    [...mainItems, ...sideItems].reduce((sum, i) => sum + i.subtotal, 0)
  );
  const isNonVeg = member.dietaryPreference === 'Non-Veg';
  return {
    memberId: String(member._id || member.id),
    memberName: member.name,
    dietaryPreference: isNonVeg ? 'Non-Veg' : 'Veg',
    dietary: isNonVeg ? 'non-veg' : 'veg',
    allergies: Array.isArray(member.allergies) ? member.allergies : [],
    excludedIngredients: Array.isArray(member.excludedIngredients)
      ? member.excludedIngredients
      : [],
    individualBudget: roundMoney(member.individualBudget || member.budget || 0),
    mainItems,
    sideItems,
    extraItems: [],
    platterTotal,
  };
}

function buildVirtualMembers(vegCount, nonVegCount, existingMembers = [], totalBudget = 0) {
  const vegPool = existingMembers.filter((m) => m.dietaryPreference !== 'Non-Veg');
  const nvPool = existingMembers.filter((m) => m.dietaryPreference === 'Non-Veg');
  const total = vegCount + nonVegCount;
  const fallbackBudget = total > 0 ? roundMoney(totalBudget / total) : 0;

  const vegMembers = [];
  for (let i = 0; i < vegCount; i += 1) {
    if (vegPool[i]) {
      vegMembers.push(vegPool[i]);
    } else {
      vegMembers.push({
        id: `veg-member-${i + 1}`,
        name: `Veg Member ${i + 1}`,
        dietaryPreference: 'Veg',
        individualBudget: fallbackBudget,
        allergies: [],
        excludedIngredients: [],
      });
    }
  }

  const nonVegMembers = [];
  for (let i = 0; i < nonVegCount; i += 1) {
    if (nvPool[i]) {
      nonVegMembers.push(nvPool[i]);
    } else {
      nonVegMembers.push({
        id: `nonveg-member-${i + 1}`,
        name: `Non-Veg Member ${i + 1}`,
        dietaryPreference: 'Non-Veg',
        individualBudget: fallbackBudget,
        allergies: [],
        excludedIngredients: [],
      });
    }
  }

  return { vegMembers, nonVegMembers };
}

function sortByTraditional(pool) {
  return [...pool].sort((a, b) => {
    const aTrad = TRADITIONAL_TN_KEYWORDS.some((kw) =>
      String(a.itemName || '').toLowerCase().includes(kw)
    );
    const bTrad = TRADITIONAL_TN_KEYWORDS.some((kw) =>
      String(b.itemName || '').toLowerCase().includes(kw)
    );
    if (aTrad !== bTrad) return aTrad ? -1 : 1;
    return Number(a.price) - Number(b.price);
  });
}

function pickTraditionalMains(pool) {
  const matches = pool.filter((item) =>
    TRADITIONAL_TN_KEYWORDS.some((kw) =>
      String(item.itemName || '').toLowerCase().includes(kw)
    )
  );
  // Prefer iconic full meals / biryani / idli / pongal / kothu parotta first
  const ranked = [...(matches.length > 0 ? matches : pool)].sort((a, b) => {
    const score = (name) => {
      const n = String(name || '').toLowerCase();
      if (n.includes('veg meals') || n.includes('chicken biryani') || n.includes('chicken kothu parotta')) return 1;
      if (n.includes('ven pongal') || n.includes('idli') || n.includes('masala dosa') || n.includes('egg dosa')) return 2;
      if (n.includes('fish curry meals') || n.includes('sambar rice') || n.includes('parotta')) return 3;
      return 4;
    };
    const diff = score(a.itemName) - score(b.itemName);
    return diff !== 0 ? diff : Number(a.price) - Number(b.price);
  });
  return ranked;
}

function comboSignature(memberPlatters) {
  return aggregateLines(memberPlatters)
    .map((l) => `${l.menuItemId}:${l.role}:${l.quantity}`)
    .sort()
    .join('|');
}

function buildSectionSummary(label, dietaryGroup, members, platters) {
  if (!members.length || !platters.length) return null;
  const items = aggregateLines(platters);
  const mainDishes = items.filter((i) => i.role === 'Main Dish');
  const sideDishes = items.filter((i) => i.role === 'Side Dish');
  const subtotal = roundMoney(items.reduce((sum, i) => sum + i.subtotal, 0));
  const heroDish = mainDishes[0] || null;
  return {
    label,
    dietaryGroup,
    memberCount: members.length,
    memberNames: members.map((m) => m.name),
    mainDishes,
    sideDishes,
    items,
    subtotal,
    heroDishName: heroDish?.itemName || '',
  };
}

/**
 * Pure core Complete Group Combo generator.
 * Returns up to 5 genuinely distinct complete group combos for ONE restaurant.
 */
function generateCompleteGroupCombosFromDocs({
  restaurant,
  vegCount,
  nonVegCount,
  mealType = 'Lunch',
  budgetLevel = 'Medium',
  totalBudget = 0,
  members = [],
}) {
  const safeVegCount = Math.max(0, Number(vegCount) || 0);
  const safeNonVegCount = Math.max(0, Number(nonVegCount) || 0);
  const totalMembers = safeVegCount + safeNonVegCount;
  const safeMeal = normalizeMealType(mealType);
  const safeBudgetLevel = normalizeBudgetLevel(budgetLevel);
  const safeBudget = roundMoney(totalBudget);

  if (!restaurant || !restaurant.isActive) {
    return {
      ok: false,
      combos: [],
      diagnostics: {
        feasible: false,
        reason: 'Restaurant is not active.',
      },
    };
  }

  if (totalMembers < 1) {
    return {
      ok: false,
      combos: [],
      diagnostics: {
        feasible: false,
        reason: 'Group must have at least 1 member.',
      },
    };
  }

  const availableMenu = (restaurant.menu || []).filter((i) => i && i.available === true);
  const mealResult = filterMenuForMeal(availableMenu, safeMeal);
  const mealPool = mealResult.items;

  const vegMainsAll = mealPool.filter((i) => isVegItem(i) && classifyRole(i) === 'Main Dish');
  const nonVegMainsAll = mealPool.filter((i) => isNonVegItem(i) && classifyRole(i) === 'Main Dish');
  const allSides = mealPool.filter((i) => classifyRole(i) === 'Side Dish');

  const vegMains = vegMainsAll.length > 0 ? vegMainsAll : mealPool.filter(isVegItem);
  const nonVegMains = nonVegMainsAll.length > 0 ? nonVegMainsAll : mealPool.filter(isNonVegItem);

  if (safeVegCount > 0 && vegMains.length === 0) {
    return {
      ok: true,
      combos: [],
      diagnostics: {
        feasible: false,
        usedAllDayFallback: mealResult.usedAllDayFallback,
        reason: `${restaurant.restaurantName} does not have available Vegetarian dishes for ${safeMeal}.`,
      },
    };
  }

  if (safeNonVegCount > 0 && nonVegMains.length === 0) {
    return {
      ok: true,
      combos: [],
      diagnostics: {
        feasible: false,
        usedAllDayFallback: mealResult.usedAllDayFallback,
        reason: `${restaurant.restaurantName} does not have available Non-Vegetarian dishes for ${safeMeal}.`,
      },
    };
  }

  const vegAsc = [...vegMains].sort((a, b) => Number(a.price) - Number(b.price));
  const vegDesc = [...vegMains].sort((a, b) => Number(b.price) - Number(a.price));
  const vegTrad = pickTraditionalMains(vegMains);
  const vegMid = vegAsc.length > 2
    ? [...vegAsc.slice(1, -1), vegAsc[0], vegAsc[vegAsc.length - 1]]
    : sortByTraditional(vegMains);

  const nvAsc = [...nonVegMains].sort((a, b) => Number(a.price) - Number(b.price));
  const nvDesc = [...nonVegMains].sort((a, b) => Number(b.price) - Number(a.price));
  const nvTrad = pickTraditionalMains(nonVegMains);
  const nvMid = nvAsc.length > 2
    ? [...nvAsc.slice(1, -1), nvAsc[0], nvAsc[nvAsc.length - 1]]
    : sortByTraditional(nonVegMains);

  const { vegMembers, nonVegMembers } = buildVirtualMembers(
    safeVegCount,
    safeNonVegCount,
    members,
    safeBudget
  );

  const strategies = [
    {
      key: 'budget-saver',
      categoryTag: 'Budget Saver',
      comboName: 'Budget Saver Group Combo',
      description: `Most affordable complete ${safeMeal.toLowerCase()} combo covering all ${totalMembers} members using real menu prices.`,
      pickVegMain: () => vegAsc[0],
      pickNonVegMain: () => nvAsc[0],
      vegSideCount: 0,
      nvSideCount: 0,
      reasonBuilder: ({ total }) =>
        `Uses the lowest-priced available dishes from ${restaurant.restaurantName} with zero paid extras to keep the total at ₹${total}.`,
    },
    {
      key: 'traditional-tamil-feast',
      categoryTag: 'Traditional Tamil Feast',
      comboName: `Traditional Tamil Nadu ${safeMeal} Feast`,
      description: `Authentic Tamil Nadu staple dishes with strict dietary-matched accompaniments for every group member.`,
      pickVegMain: () => vegTrad[0],
      pickNonVegMain: () => nvTrad[0],
      vegSideCount: 2,
      nvSideCount: 2,
      reasonBuilder: ({ vegSection, nonVegSection }) => {
        const picks = [vegSection?.heroDishName, nonVegSection?.heroDishName].filter(Boolean);
        return `Classic Tamil Nadu pairing featuring ${picks.join(' & ')} served with strictly separated Veg and Non-Veg accompaniments.`;
      },
    },
    {
      key: 'balanced-group',
      categoryTag: 'Balanced Group Combo',
      comboName: 'Balanced Group Combo',
      description: `Well-balanced mid-range mains paired with dietary-matched side dishes for all ${totalMembers} members.`,
      pickVegMain: (_, idx) => vegMid[idx % Math.min(2, vegMid.length)],
      pickNonVegMain: (_, idx) => nvMid[idx % Math.min(2, nvMid.length)],
      vegSideCount: 1,
      nvSideCount: 1,
      reasonBuilder: () =>
        `Balances taste, portion completeness, and cost with dietary-matched side dishes across the entire group.`,
    },
    {
      key: 'variety-group',
      categoryTag: 'Variety Group Combo',
      comboName: 'Variety Group Combo',
      description: `Multiple distinct dishes across your group so everyone gets to share a wider Tamil Nadu spread.`,
      pickVegMain: (_, idx) => vegTrad[idx % vegTrad.length],
      pickNonVegMain: (_, idx) => nvTrad[idx % nvTrad.length],
      vegSideCount: 1,
      nvSideCount: 1,
      reasonBuilder: ({ vegSection, nonVegSection }) => {
        const uniqueMains = new Set([
          ...(vegSection?.mainDishes || []).map((d) => d.itemName),
          ...(nonVegSection?.mainDishes || []).map((d) => d.itemName),
        ]);
        return `Spreads ${uniqueMains.size} different main dish varieties across your table with strictly matched accompaniments.`;
      },
    },
    {
      key: 'premium-group',
      categoryTag: 'Premium Group Combo',
      comboName: 'Premium Group Combo',
      description: `Higher-tier signature mains with the fullest dietary-matched accompaniment pairing from this kitchen.`,
      pickVegMain: (_, idx) => vegDesc[idx % Math.min(2, vegDesc.length)],
      pickNonVegMain: (_, idx) => nvDesc[idx % Math.min(2, nvDesc.length)],
      vegSideCount: 2,
      nvSideCount: 2,
      reasonBuilder: () =>
        `Highlights signature higher-value dishes on ${restaurant.restaurantName}'s menu with strictly separated Veg & Non-Veg sides.`,
    },
  ];

  const seenSignatures = new Set();
  const combos = [];

  for (const strategy of strategies) {
    const vegPlatters = vegMembers.map((member, idx) => {
      const main = strategy.pickVegMain(member, idx);
      const sides = pickSidesForMain(main, allSides, true, Math.min(strategy.vegSideCount, allSides.length));
      return buildPlatter(member, main, sides);
    });

    const nonVegPlatters = nonVegMembers.map((member, idx) => {
      const main = strategy.pickNonVegMain(member, idx);
      const sides = pickSidesForMain(main, allSides, false, Math.min(strategy.nvSideCount, allSides.length));
      return buildPlatter(member, main, sides);
    });

    const memberPlatters = [...vegPlatters, ...nonVegPlatters];
    if (memberPlatters.length !== totalMembers) continue;

    const sig = comboSignature(memberPlatters);
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);

    const vegSection = buildSectionSummary(
      `Vegetarian Platter (${safeVegCount} ${safeVegCount === 1 ? 'Member' : 'Members'})`,
      'Veg',
      vegMembers,
      vegPlatters
    );
    const nonVegSection = buildSectionSummary(
      `Non-Vegetarian Platter (${safeNonVegCount} ${safeNonVegCount === 1 ? 'Member' : 'Members'})`,
      'Non-Veg',
      nonVegMembers,
      nonVegPlatters
    );

    const vegSubtotal = vegSection?.subtotal || 0;
    const nonVegSubtotal = nonVegSection?.subtotal || 0;
    const additionalSubtotal = 0;
    const totalPrice = roundMoney(vegSubtotal + nonVegSubtotal + additionalSubtotal);
    const pricePerPerson = roundMoney(totalPrice / totalMembers);
    const withinBudget = safeBudget > 0 ? totalPrice <= safeBudget : true;
    const overBudgetBy = withinBudget ? 0 : roundMoney(totalPrice - safeBudget);
    const savingsUnderBudget = withinBudget && safeBudget > 0
      ? roundMoney(safeBudget - totalPrice)
      : 0;

    const reason = strategy.reasonBuilder({
      vegSection,
      nonVegSection,
      vegTotal: vegSubtotal,
      nvTotal: nonVegSubtotal,
      total: totalPrice,
    });

    combos.push({
      id: `${String(restaurant._id)}-${strategy.key}-${safeMeal.toLowerCase()}`,
      categoryTag: strategy.categoryTag,
      comboName: strategy.comboName,
      description: strategy.description,
      reason,
      mealType: safeMeal,
      budgetLevel: safeBudgetLevel,
      restaurantId: String(restaurant._id),
      restaurantName: restaurant.restaurantName,
      restaurantLocation: restaurant.location || '',
      totalMembers,
      vegCount: safeVegCount,
      nonVegCount: safeNonVegCount,
      vegSection,
      nonVegSection,
      vegSubtotal,
      nonVegSubtotal,
      additionalSubtotal,
      totalPrice,
      pricePerPerson,
      groupBudget: safeBudget,
      withinBudget,
      overBudgetBy,
      savingsUnderBudget,
      budgetStatus: withinBudget ? 'Within Budget' : 'Over Budget',
      memberPlatters,
      usedAllDayFallback: mealResult.usedAllDayFallback,
    });
  }

  return {
    ok: true,
    combos,
    diagnostics: {
      feasible: combos.length > 0,
      generatedCount: combos.length,
      usedAllDayFallback: mealResult.usedAllDayFallback,
      reason:
        combos.length > 0
          ? ''
          : `No complete group combinations could be built at ${restaurant.restaurantName} for ${safeMeal}.`,
    },
  };
}

/**
 * DB-backed service: Generate complete group combos from MongoDB Group + Restaurant(s).
 */
async function generateCompleteGroupCombos({
  groupId,
  restaurantId,
  mealType,
  budgetLevel,
  vegCount,
  nonVegCount,
  totalMembers,
  totalBudget,
}) {
  let group = null;
  if (groupId) {
    if (!isValidObjectId(groupId)) {
      return { ok: false, status: 400, message: 'Invalid groupId format.' };
    }
    group = await Group.findById(groupId);
    if (!group) {
      return { ok: false, status: 404, message: 'Group not found.' };
    }
  }

  const resolvedMeal = normalizeMealType(mealType || group?.mealType || 'Lunch');
  const resolvedBudgetLevel = normalizeBudgetLevel(budgetLevel || group?.budgetLevel || 'Medium');
  const resolvedBudget = roundMoney(totalBudget ?? group?.totalBudget ?? 0);

  let resolvedVegCount = vegCount;
  let resolvedNonVegCount = nonVegCount;
  let resolvedMembers = [];

  if (group && Array.isArray(group.members) && group.members.length > 0) {
    resolvedMembers = group.members;
    if (resolvedVegCount === undefined || resolvedNonVegCount === undefined) {
      resolvedVegCount = group.members.filter((m) => m.dietaryPreference !== 'Non-Veg').length;
      resolvedNonVegCount = group.members.filter((m) => m.dietaryPreference === 'Non-Veg').length;
    }
  }

  resolvedVegCount = Number(resolvedVegCount ?? 0);
  resolvedNonVegCount = Number(resolvedNonVegCount ?? 0);
  const expectedTotal =
    totalMembers !== undefined
      ? Number(totalMembers)
      : group?.totalMembers ?? resolvedVegCount + resolvedNonVegCount;

  if (
    !Number.isInteger(resolvedVegCount) ||
    !Number.isInteger(resolvedNonVegCount) ||
    resolvedVegCount < 0 ||
    resolvedNonVegCount < 0
  ) {
    return { ok: false, status: 400, message: 'Veg and Non-Veg counts must be non-negative integers.' };
  }

  if (resolvedVegCount + resolvedNonVegCount !== expectedTotal) {
    return {
      ok: false,
      status: 400,
      message: `Veg count (${resolvedVegCount}) + Non-Veg count (${resolvedNonVegCount}) must equal total members (${expectedTotal}).`,
    };
  }

  let restaurant;
  if (restaurantId) {
    if (!isValidObjectId(restaurantId)) {
      return { ok: false, status: 400, message: 'Invalid restaurantId format.' };
    }
    restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant || !restaurant.isActive) {
      return { ok: false, status: 404, message: 'Selected restaurant not found or inactive.' };
    }
  } else {
    const active = await Restaurant.find({ isActive: true }).sort({ createdAt: -1 });
    restaurant = active[0] || null;
  }

  if (!restaurant) {
    return {
      ok: false,
      status: 404,
      message: 'No active restaurants are available.',
    };
  }

  const result = generateCompleteGroupCombosFromDocs({
    restaurant,
    vegCount: resolvedVegCount,
    nonVegCount: resolvedNonVegCount,
    mealType: resolvedMeal,
    budgetLevel: resolvedBudgetLevel,
    totalBudget: resolvedBudget,
    members: resolvedMembers,
  });

  return {
    ok: result.ok,
    status: result.ok ? 200 : 400,
    group: group
      ? {
          _id: group._id,
          groupName: group.groupName,
          groupCode: group.groupCode,
          totalMembers: expectedTotal,
          vegCount: resolvedVegCount,
          nonVegCount: resolvedNonVegCount,
          mealType: resolvedMeal,
          budgetLevel: resolvedBudgetLevel,
          totalBudget: resolvedBudget,
        }
      : {
          totalMembers: expectedTotal,
          vegCount: resolvedVegCount,
          nonVegCount: resolvedNonVegCount,
          mealType: resolvedMeal,
          budgetLevel: resolvedBudgetLevel,
          totalBudget: resolvedBudget,
        },
    restaurant: {
      _id: restaurant._id,
      restaurantName: restaurant.restaurantName,
      location: restaurant.location,
      cuisineTypes: restaurant.cuisineTypes,
    },
    combos: result.combos,
    diagnostics: result.diagnostics,
  };
}

module.exports = {
  generateCompleteGroupCombosFromDocs,
  generateCompleteGroupCombos,
};
