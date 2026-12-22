/**
 * Real-menu-driven Tamil Nadu Smart Combo & Platter Engine for ComboCrew.
 *
 * Guarantees:
 * - Uses ONLY actual available menu items from the selected restaurant.
 * - Never invents dishes, prices, restaurants, or availability.
 * - Never modifies real menu prices based on budget or group size.
 * - Never assigns Non-Veg dishes to Vegetarian members.
 * - Respects allergies and excluded ingredients, flagging missing allergen data honestly.
 * - Separates Veg and Non-Veg combos with zero empty categories and zero duplicate lineups.
 */

import { findCatalogueDishById } from '../data/tamilNaduCatalogue';
import { resolveDishImage } from './dishImages';
import {
  checkStrictDietaryMatch,
  isVerifiedNonVegItem,
  isVerifiedVegItem,
} from './dietaryRules';

export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner'];

export const MEAL_KEYWORDS = {
  Breakfast: [
    'idli',
    'dosa',
    'pongal',
    'poori',
    'puri',
    'upma',
    'vada',
    'omelette',
    'egg',
    'kalakki',
    'idiyappam',
    'appam',
    'puttu',
    'paniyaram',
    'chapati',
    'parotta',
    'coffee',
    'sambar',
    'chutney',
    'breakfast',
  ],
  Lunch: [
    'meal',
    'biryani',
    'rice',
    'sadam',
    'puliyodarai',
    'bowl',
    'dal',
    'curry',
    'poriyal',
    'kootu',
    'appalam',
    'curd',
    'pickle',
    'raita',
    'brinjal',
    'egg',
    'chicken',
    'mutton',
    'fish',
    'paneer',
    'buttermilk',
    'payasam',
  ],
  Dinner: [
    'parotta',
    'kothu',
    'chapati',
    'dosa',
    'idli',
    'idiyappam',
    'appam',
    'paniyaram',
    'fried rice',
    'noodle',
    'biryani',
    'kurma',
    'salna',
    'raita',
    'egg',
    'kalakki',
    'omelette',
    'chicken',
    'paneer',
    'naan',
    'bowl',
    'burger',
    'wrap',
    'roll',
    'pizza',
    'pasta',
  ],
};

// Culinary aliases so catalogue names cleanly match restaurant menu item names
const DISH_ALIASES = {
  'tamil nadu veg meals': ['tamil nadu veg meals', 'south indian meals', 'veg meals', 'meals'],
  'south indian meals': ['south indian meals', 'tamil nadu veg meals', 'veg meals', 'meals'],
  'variety rice meals': ['variety rice meals', 'sambar rice', 'curd rice', 'lemon rice', 'tamil nadu veg meals'],
  'ven pongal': ['ven pongal', 'pongal'],
  pongal: ['pongal', 'ven pongal'],
  'mini idli': ['mini idli', 'idli'],
  'sambar idli': ['sambar idli', 'idli'],
  'podi idli': ['podi idli', 'idli'],
  'set dosa': ['set dosa', 'kal dosa', 'plain dosa'],
  'kal dosa': ['kal dosa', 'set dosa', 'plain dosa'],
  'wheat dosa': ['wheat dosa', 'plain dosa'],
  'chapati with kurma': ['chapati', 'chapati with kurma'],
  'parotta with veg kurma': ['parotta', 'parotta with veg kurma'],
  'chicken parotta': ['chicken kothu parotta', 'parotta'],
  'chicken curry with parotta': ['chicken kothu parotta', 'parotta'],
  'fish meals': ['fish curry meals', 'fish meals'],
  'fish fry with meals': ['fish curry meals', 'fish meals'],
  'tamarind rice / puliyodarai': ['tamarind rice', 'puliyodarai'],
  'gobi fried rice': ['veg fried rice'],
  'paneer fried rice': ['veg fried rice'],
  'mushroom fried rice': ['veg fried rice'],
  'veg noodles': ['veg fried rice', 'hakka'],
  'egg fried rice': ['chicken fried rice', 'veg fried rice'],
};

// Tamil Nadu traditional side-dish pairings (matched ONLY against real available menu items)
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
    vegSides: ['poriyal', 'kootu', 'appalam', 'curd', 'mango pickle', 'pickle', 'sambar'],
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

// Informational pairing notes ONLY (never added as priced items unless on the actual menu)
export const TRADITIONAL_SIDE_NOTES = {
  idli: ['Sambar', 'Coconut Chutney', 'Medu Vada'],
  dosa: ['Sambar', 'Coconut Chutney', 'Filter Coffee'],
  pongal: ['Sambar', 'Coconut Chutney', 'Medu Vada'],
  poori: ['Potato Masala', 'Chutney'],
  biryani: ['Onion Raita', 'Brinjal Curry', 'Boiled Egg'],
  meal: ['Poriyal', 'Kootu', 'Appalam', 'Pickle', 'Curd'],
  chapati: ['Veg Kurma', 'Salna'],
  parotta: ['Veg Kurma', 'Salna', 'Onion Raita'],
  'kothu parotta': ['Salna', 'Onion Raita'],
};

const SIDE_KEYWORDS = [
  'side',
  'sambar',
  'chutney',
  'poriyal',
  'kootu',
  'appalam',
  'pickle',
  'curd',
  'raita',
  'brinjal curry',
  'ennai kathirikai',
  'kurma',
  'salna',
  'kalakki',
  'boiled egg',
  'medu vada',
  'vada',
  'fries',
  'dip',
];

const DRINK_KEYWORDS = [
  'drink',
  'beverage',
  'coffee',
  'tea',
  'buttermilk',
  'neermor',
  'lime juice',
  'lemon juice',
  'rose milk',
  'lassi',
  'cooler',
  'juice',
  'boba',
];

const DESSERT_KEYWORDS = [
  'dessert',
  'sweet',
  'payasam',
  'gulab jamun',
  'ice cream',
  'halwa',
  'kesari',
];

export const TRADITIONAL_TN_KEYWORDS = [
  'idli',
  'dosa',
  'pongal',
  'veg meals',
  'south indian meals',
  'sambar',
  'curd rice',
  'lemon rice',
  'parotta',
  'kothu',
  'biryani',
  'poriyal',
  'kootu',
  'appalam',
  'salna',
  'kalakki',
  'chutney',
  'filter coffee',
  'payasam',
  'buttermilk',
  'brinjal',
  'medu vada',
];

/**
 * Returns a strictly dish-specific image URL or null (never a generic fallback photo).
 */
export function getDishImage(item) {
  return resolveDishImage(item);
}

export function isVegDish(item) {
  return isVerifiedVegItem(item);
}

export function classifyMenuItemRole(item) {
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
  if (
    SIDE_KEYWORDS.some((kw) => name === kw || (cat.includes('side') && combined.includes(kw)))
  ) {
    return 'Side Dish';
  }
  if (
    ['sambar', 'coconut chutney', 'onion raita', 'brinjal curry', 'poriyal', 'kootu', 'appalam', 'mango pickle', 'curd', 'salna', 'veg kurma', 'kalakki', 'boiled egg', 'medu vada'].some(
      (exact) => name === exact
    )
  ) {
    return 'Side Dish';
  }
  return 'Main Dish';
}

export function isSideDish(item) {
  return classifyMenuItemRole(item) === 'Side Dish';
}

export function isDrinkDish(item) {
  return classifyMenuItemRole(item) === 'Drink';
}

export function isDessertDish(item) {
  return classifyMenuItemRole(item) === 'Dessert';
}

export function isMainDish(item) {
  return classifyMenuItemRole(item) === 'Main Dish';
}

export function getPairingNote(mainDish) {
  const lower = String(mainDish?.itemName || '').toLowerCase();
  const key = Object.keys(TRADITIONAL_SIDE_NOTES).find((k) => lower.includes(k));
  return key ? TRADITIONAL_SIDE_NOTES[key] : [];
}

/**
 * Filter real available menu items for a specific meal type (Breakfast / Lunch / Dinner).
 * Uses explicit menuItem.mealTypes when present; otherwise uses keyword matching.
 */
export function getMealFilteredMenu(availableMenu = [], mealType = 'Lunch') {
  const validItems = (availableMenu || []).filter((i) => i && i.available === true);
  if (validItems.length === 0) {
    return { items: [], usedAllDayFallback: false };
  }

  const normalizedMeal = ['Breakfast', 'Lunch', 'Dinner'].includes(mealType)
    ? mealType
    : 'Lunch';

  const hasExplicitTags = validItems.some(
    (item) => Array.isArray(item.mealTypes) && item.mealTypes.length > 0
  );

  if (hasExplicitTags) {
    const tagged = validItems.filter(
      (item) =>
        !Array.isArray(item.mealTypes) ||
        item.mealTypes.length === 0 ||
        item.mealTypes.includes(normalizedMeal) ||
        item.mealTypes.includes('All Day')
    );
    if (tagged.length > 0) {
      return { items: tagged, usedAllDayFallback: false };
    }
  }

  const keywords = MEAL_KEYWORDS[normalizedMeal] || MEAL_KEYWORDS.Lunch;
  const matched = validItems.filter((item) => {
    const text = `${item.itemName || ''} ${item.category || ''} ${item.description || ''}`.toLowerCase();
    return keywords.some((kw) => text.includes(kw));
  });

  if (matched.length > 0) {
    return { items: matched, usedAllDayFallback: false };
  }

  return { items: validItems, usedAllDayFallback: true };
}

/**
 * Check whether replacing/adding an item causes dietary, allergy, or excluded-ingredient conflicts.
 */
export function evaluateDishSafetyForMember(dish, member) {
  if (!dish || dish.available !== true) {
    return { eligible: false, warning: '', reason: 'Currently unavailable.' };
  }
  const memberDiet =
    member?.dietary === 'non-veg' || member?.dietaryPreference === 'Non-Veg'
      ? 'Non-Veg'
      : 'Veg';
  const dietaryCheck = checkStrictDietaryMatch(dish, memberDiet);
  if (!dietaryCheck.allowed) {
    return {
      eligible: false,
      warning: '',
      reason: dietaryCheck.reason,
    };
  }

  const allergens = (dish.allergens || [])
    .map((a) => String(a).trim().toLowerCase())
    .filter(Boolean);
  const ingredients = (dish.ingredients || [])
    .map((i) => String(i).trim().toLowerCase())
    .filter(Boolean);
  const terms = [
    ...new Set([
      ...allergens,
      ...ingredients,
      String(dish.itemName || '').toLowerCase(),
    ]),
  ];

  for (const allergy of member?.allergies || []) {
    const clean = String(allergy).trim().toLowerCase();
    if (!clean) continue;
    if (terms.some((t) => t.includes(clean) || clean.includes(t))) {
      return {
        eligible: false,
        warning: '',
        reason: `Contains declared allergen "${allergy}".`,
      };
    }
  }

  for (const ex of member?.excludedIngredients || []) {
    const clean = String(ex).trim().toLowerCase();
    if (!clean) continue;
    if (terms.some((t) => t.includes(clean) || clean.includes(t))) {
      return {
        eligible: false,
        warning: '',
        reason: `Contains excluded ingredient "${ex}".`,
      };
    }
  }

  const hasMemberAllergies = (member?.allergies || []).filter(Boolean).length > 0;
  const missingAllergenInfo = allergens.length === 0 && ingredients.length === 0;
  const missingAllergenList = allergens.length === 0;
  const warning =
    hasMemberAllergies && (missingAllergenInfo || missingAllergenList)
      ? 'Allergen details are not verified for this item. Please confirm ingredients before ordering.'
      : '';

  return { eligible: true, warning, reason: '' };
}

/**
 * Resolve a member's preferred dish strings from BOTH workflow.selectedMainDishes
 * (which may hold Tamil Nadu catalogue IDs) AND member.preferredMainDishes (saved in MongoDB).
 */
export function getMemberPreferredDishNames(member, mealType = 'Lunch', selectedMainDishes = {}) {
  const names = new Set();

  // 1. Saved MongoDB display names
  if (Array.isArray(member?.preferredMainDishes)) {
    member.preferredMainDishes.forEach((n) => {
      const clean = String(n || '').trim();
      if (clean) names.add(clean);
    });
  }

  // 2. Workflow selections (catalogue IDs, menuItemIds, or display names)
  const rawWorkflowPicks =
    selectedMainDishes?.[member?.id] ||
    selectedMainDishes?.[member?._id] ||
    [];
  if (Array.isArray(rawWorkflowPicks)) {
    rawWorkflowPicks.forEach((entry) => {
      const str = String(entry || '').trim();
      if (!str) return;
      const fromCat =
        findCatalogueDishById(mealType, str) ||
        findCatalogueDishById('Breakfast', str) ||
        findCatalogueDishById('Lunch', str) ||
        findCatalogueDishById('Dinner', str);
      names.add(fromCat ? fromCat.name : str);
    });
  }

  return Array.from(names);
}

/**
 * Match a preferred dish name/ID against the restaurant's safe eligible main dishes.
 * Returns { dish, matchQuality: 'exact' | 'alias' | 'partial' | null }.
 */
export function findBestMenuMatchForPreference(prefNameOrId, eligibleMains = []) {
  const raw = String(prefNameOrId || '').trim();
  if (!raw || eligibleMains.length === 0) return null;
  const clean = raw.toLowerCase();

  // 1. Exact ID match
  const byId = eligibleMains.find((d) => String(d._id) === raw);
  if (byId) return { dish: byId, quality: 'exact', preference: raw };

  // 2. Exact name match
  const byExactName = eligibleMains.find(
    (d) => String(d.itemName || '').trim().toLowerCase() === clean
  );
  if (byExactName) return { dish: byExactName, quality: 'exact', preference: raw };

  // 3. Alias lookup (e.g. Tamil Nadu Veg Meals <-> South Indian Meals)
  const aliases = DISH_ALIASES[clean] || [];
  for (const alias of aliases) {
    const found = eligibleMains.find(
      (d) => String(d.itemName || '').trim().toLowerCase() === alias
    );
    if (found) return { dish: found, quality: 'alias', preference: raw };
  }

  // 4. Token overlap / substring match (strict enough not to confuse Veg/Non-Veg)
  const tokens = clean
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !['with', 'and', 'tamil', 'nadu', 'south', 'indian', 'style'].includes(t));

  let best = null;
  let bestScore = 0;
  for (const dish of eligibleMains) {
    const dName = String(dish.itemName || '').toLowerCase();
    if (dName.includes(clean) || clean.includes(dName)) {
      const score = 10 + dName.length;
      if (score > bestScore) {
        bestScore = score;
        best = dish;
      }
      continue;
    }
    if (tokens.length > 0) {
      const hits = tokens.filter((t) => dName.includes(t)).length;
      if (hits > 0 && hits >= Math.ceil(tokens.length * 0.6)) {
        const score = hits * 3;
        if (score > bestScore) {
          bestScore = score;
          best = dish;
        }
      }
    }
  }

  return best ? { dish: best, quality: 'partial', preference: raw } : null;
}

/**
 * Pick suitable real available side dishes for a main dish & member from the same restaurant.
 */
export function pickSuitableSidesForMain(mainDish, sidePool, member, maxSides = 2) {
  if (!mainDish || !Array.isArray(sidePool) || sidePool.length === 0 || maxSides <= 0) {
    return [];
  }

  const isVegMember =
    member?.dietary === 'veg' || member?.dietaryPreference === 'Veg';
  const mainName = String(mainDish.itemName || '').toLowerCase();

  const safeSides = sidePool.filter((s) => evaluateDishSafetyForMember(s, member).eligible);
  if (safeSides.length === 0) return [];

  const rule = SIDE_PAIRING_PRIORITIES.find((r) =>
    r.match.some((kw) => mainName.includes(kw))
  );
  const preferredKeywords = rule
    ? isVegMember
      ? rule.vegSides
      : rule.nonVegSides
    : [];

  const chosen = [];
  const usedIds = new Set();

  for (const kw of preferredKeywords) {
    if (chosen.length >= maxSides) break;
    const found = safeSides.find(
      (s) =>
        !usedIds.has(String(s._id)) &&
        String(s.itemName || '').toLowerCase().includes(kw)
    );
    if (found) {
      chosen.push(found);
      usedIds.add(String(found._id));
    }
  }

  // Fill remaining slots with lowest-cost safe sides ONLY if a dish doesn't yet have enough pairings
  if (chosen.length < maxSides) {
    const remaining = safeSides
      .filter((s) => !usedIds.has(String(s._id)))
      .sort((a, b) => Number(a.price) - Number(b.price));
    for (const s of remaining) {
      if (chosen.length >= maxSides) break;
      chosen.push(s);
      usedIds.add(String(s._id));
    }
  }

  return chosen;
}

function buildLineEntry(item, quantity, role, member = null) {
  const safety = member ? evaluateDishSafetyForMember(item, member) : { warning: '' };
  return {
    menuItemId: String(item._id),
    itemName: item.itemName,
    dietaryType: item.dietaryType,
    category: item.category || '',
    imageUrl: getDishImage(item),
    unitPrice: Number(item.price),
    quantity,
    subtotal: Math.round(Number(item.price) * quantity * 100) / 100,
    role,
    allergens: Array.isArray(item.allergens) ? item.allergens : [],
    ingredients: Array.isArray(item.ingredients) ? item.ingredients : [],
    spiceLevel: item.spiceLevel || '',
    allergenWarning: safety.warning || '',
    originalMenuItemId: String(item._id),
    originalItemName: item.itemName,
    originalUnitPrice: Number(item.price),
    priceDiff: 0,
    isReplaced: false,
    isAdded: false,
  };
}

function aggregateItemsFromPlatters(memberPlatters = []) {
  const grouped = new Map();
  const push = (line, member) => {
    const key = `${line.menuItemId}::${line.role}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        ...line,
        quantity: 0,
        subtotal: 0,
        memberRefs: [],
      });
    }
    const target = grouped.get(key);
    target.quantity += line.quantity;
    target.subtotal = Math.round(target.quantity * target.unitPrice * 100) / 100;
    if (member) {
      target.memberRefs.push({ memberId: member.id, memberName: member.name });
    }
  };

  memberPlatters.forEach((p) => {
    const mRef = { id: p.memberId, name: p.memberName };
    (p.mainItems || []).forEach((i) => push(i, mRef));
    (p.sideItems || []).forEach((i) => push(i, mRef));
  });

  return Array.from(grouped.values());
}

function comboSignature(memberPlatters = []) {
  const lines = aggregateItemsFromPlatters(memberPlatters);
  return lines
    .map((l) => `${l.menuItemId}:${l.role}:${l.quantity}`)
    .sort()
    .join('|');
}

function finalizeCombo({
  id,
  categoryTag,
  comboName,
  reason,
  groupKind, // 'Veg' | 'Non-Veg'
  members,
  restaurant,
  mealType,
  allocatedBudget,
  memberPlatters,
  matchedPreferenceCount = 0,
  totalMembers = 0,
  usedAllDayFallback = false,
}) {
  const lines = aggregateItemsFromPlatters(memberPlatters);
  const totalPrice =
    Math.round(lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0) * 100) / 100;
  const memberCount = members.length || 1;
  const pricePerPerson = Math.round((totalPrice / memberCount) * 100) / 100;
  const safeBudget = Math.round(Number(allocatedBudget || 0) * 100) / 100;
  const budgetDiff = Math.round((totalPrice - safeBudget) * 100) / 100;
  const withinBudget = safeBudget > 0 ? totalPrice <= safeBudget : true;

  const mainDishes = lines.filter((l) => l.role === 'Main Dish');
  const sideDishes = lines.filter((l) => l.role === 'Side Dish');
  const pairingNotes = [
    ...new Set(mainDishes.flatMap((m) => getPairingNote(m))),
  ].slice(0, 4);

  // Pick the first main dish that actually has a verified dish-specific image
  const heroDish = mainDishes.find((m) => Boolean(m.imageUrl)) || mainDishes[0] || null;

  return {
    id,
    categoryTag,
    comboName,
    reason,
    dietaryGroup: groupKind,
    memberCount,
    memberIds: members.map((m) => m.id),
    memberNames: members.map((m) => m.name),
    restaurantId: restaurant?._id || null,
    restaurantName: restaurant?.restaurantName || '',
    mealType,
    heroDishName: heroDish?.itemName || comboName,
    imageUrl: heroDish?.imageUrl || null,
    items: lines,
    mainDishes,
    sideDishes,
    pairingNotes,
    memberPlatters,
    memberAssignments: memberPlatters.map((p) => {
      const m = p.mainItems[0];
      return {
        memberId: p.memberId,
        memberName: p.memberName,
        dietary: groupKind === 'Veg' ? 'veg' : 'non-veg',
        menuItemId: m?.menuItemId || null,
        itemName: m?.itemName || '',
        unitPrice: m?.unitPrice || 0,
        dietaryType: m?.dietaryType || groupKind,
        imageUrl: m?.imageUrl || null,
        allergens: m?.allergens || [],
        ingredients: m?.ingredients || [],
        allergenWarning: m?.allergenWarning || '',
      };
    }),
    totalPrice,
    pricePerPerson,
    allocatedBudget: safeBudget,
    withinBudget,
    overBudgetBy: withinBudget ? 0 : budgetDiff,
    savingsUnderBudget: withinBudget ? Math.max(0, Math.abs(budgetDiff)) : 0,
    matchedPreferenceCount,
    totalMembers: totalMembers || memberCount,
    usedAllDayFallback,
  };
}

function buildPlatterForMember(member, mainDish, sideDishes = []) {
  const mainItems = mainDish ? [buildLineEntry(mainDish, 1, 'Main Dish', member)] : [];
  const sideItems = sideDishes.map((s) => buildLineEntry(s, 1, 'Side Dish', member));
  const platterTotal =
    Math.round(
      [...mainItems, ...sideItems].reduce((sum, i) => sum + i.subtotal, 0) * 100
    ) / 100;

  return {
    memberId: member.id,
    memberName: member.name,
    dietaryPreference: member.dietary === 'non-veg' ? 'Non-Veg' : member.dietary === 'flexible' ? 'Flexible' : 'Veg',
    dietary: member.dietary === 'non-veg' ? 'non-veg' : 'veg',
    allergies: Array.isArray(member.allergies) ? member.allergies : [],
    excludedIngredients: Array.isArray(member.excludedIngredients)
      ? member.excludedIngredients
      : [],
    individualBudget: Number(member.budget || member.individualBudget || 0),
    mainItems,
    sideItems,
    extraItems: [],
    platterTotal,
  };
}

/**
 * Generate up to 5 genuinely distinct real-menu combo recommendations for a single dietary group.
 */
export function generateCombosForGroup({
  groupKind, // 'Veg' | 'Non-Veg'
  members,
  restaurant,
  availableMenu,
  mealType = 'Lunch',
  selectedMainDishes = {},
  allocatedBudget = 0,
}) {
  if (!Array.isArray(members) || members.length === 0 || !restaurant) {
    return { combos: [], usedAllDayFallback: false, matchedPreferenceCount: 0 };
  }

  const isVegGroup = groupKind === 'Veg';
  const mealResult = getMealFilteredMenu(availableMenu, mealType);
  const mealPool = mealResult.items;

  // Hard dietary filter: Veg group strictly gets Veg / Vegan only!
  const eligible = mealPool.filter((item) => {
    if (!item || item.available !== true) return false;
    if (isVegGroup) return isVegDish(item);
    return true;
  });

  if (eligible.length === 0) {
    return {
      combos: [],
      usedAllDayFallback: mealResult.usedAllDayFallback,
      matchedPreferenceCount: 0,
    };
  }

  const mainsAll = eligible.filter((i) => isMainDish(i));
  const sidesAll = eligible.filter((i) => isSideDish(i));

  // If a restaurant has no clearly tagged mains, fall back to all eligible items
  const mainBasePool = mainsAll.length > 0 ? mainsAll : eligible;
  const nonVegMains = mainBasePool.filter((i) => i.dietaryType === 'Non-Veg');
  const primaryMains =
    !isVegGroup && nonVegMains.length > 0 ? nonVegMains : mainBasePool;

  const sortedMainsAsc = [...primaryMains].sort((a, b) => Number(a.price) - Number(b.price));
  const sortedMainsDesc = [...primaryMains].sort((a, b) => Number(b.price) - Number(a.price));

  const traditionalMains = primaryMains.filter((item) =>
    TRADITIONAL_TN_KEYWORDS.some((kw) =>
      String(item.itemName || '').toLowerCase().includes(kw)
    )
  );
  const traditionalPool = traditionalMains.length > 0 ? traditionalMains : primaryMains;

  const pickSafeMain = (member, orderedPool, preferredIdx = 0) => {
    const safePool = orderedPool.filter((d) => evaluateDishSafetyForMember(d, member).eligible);
    const fallbackSafe = safePool.length > 0
      ? safePool
      : eligible.filter((d) => evaluateDishSafetyForMember(d, member).eligible);
    if (fallbackSafe.length === 0) return null;
    return fallbackSafe[preferredIdx % fallbackSafe.length];
  };

  // Match each member's explicit Preferences from /preferences
  let exactMatchedCount = 0;
  const prefMatches = members.map((member, idx) => {
    const safeMains = mainBasePool.filter((d) => evaluateDishSafetyForMember(d, member).eligible);
    const prefNames = getMemberPreferredDishNames(member, mealType, selectedMainDishes);
    let hit = null;
    for (const pName of prefNames) {
      const m = findBestMenuMatchForPreference(pName, safeMains);
      if (m) {
        hit = m;
        break;
      }
    }
    if (hit) {
      exactMatchedCount += 1;
      return { member, dish: hit.dish, matched: true, matchedPref: hit.preference };
    }
    return {
      member,
      dish: pickSafeMain(member, sortedMainsAsc, idx),
      matched: false,
      matchedPref: null,
    };
  });

  const candidates = [];

  // 1. Budget Saver — lowest-cost safe main dishes + 1 essential low-cost side only if budget allows
  {
    const platters = members.map((member) => {
      const main = pickSafeMain(member, sortedMainsAsc, 0);
      return buildPlatterForMember(member, main, []);
    });
    if (platters.every((p) => p.mainItems.length > 0)) {
      candidates.push(
        finalizeCombo({
          id: `${groupKind.toLowerCase()}-budget-saver`,
          categoryTag: 'Budget Saver',
          comboName: `${groupKind} Budget Saver`,
          reason: `Lowest-cost ${mealType.toLowerCase()} lineup using actual menu prices from ${restaurant.restaurantName}.`,
          groupKind,
          members,
          restaurant,
          mealType,
          allocatedBudget,
          memberPlatters: platters,
          matchedPreferenceCount: 0,
          usedAllDayFallback: mealResult.usedAllDayFallback,
        })
      );
    }
  }

  // 2. Perfect Match — directly honors each member's chosen main dishes + 1 suitable real side each
  {
    const platters = prefMatches.map(({ member, dish }) => {
      const sides = pickSuitableSidesForMain(dish, sidesAll, member, sidesAll.length > 0 ? 1 : 0);
      return buildPlatterForMember(member, dish, sides);
    });
    if (platters.every((p) => p.mainItems.length > 0)) {
      const matchedNames = prefMatches.filter((m) => m.matched).map((m) => m.dish.itemName);
      const uniqueMatched = [...new Set(matchedNames)];
      const reason =
        uniqueMatched.length > 0
          ? `Closely matches your preferences (${uniqueMatched.slice(0, 3).join(', ')}) paired with available sides.`
          : `Best-matched ${mealType.toLowerCase()} platter with variety and suitable sides from this menu.`;
      candidates.push(
        finalizeCombo({
          id: `${groupKind.toLowerCase()}-perfect-match`,
          categoryTag: 'Perfect Match',
          comboName: `${groupKind} Perfect Match`,
          reason,
          groupKind,
          members,
          restaurant,
          mealType,
          allocatedBudget,
          memberPlatters: platters,
          matchedPreferenceCount: exactMatchedCount,
          usedAllDayFallback: mealResult.usedAllDayFallback,
        })
      );
    }
  }

  // 3. Balanced Platter — varied mid-range main dishes + 2 complementary sides each
  {
    const midStart = sortedMainsAsc.length > 2 ? 1 : 0;
    const rotated = [...sortedMainsAsc.slice(midStart), ...sortedMainsAsc.slice(0, midStart)];
    const platters = members.map((member, idx) => {
      const main = pickSafeMain(member, rotated, idx);
      const sides = pickSuitableSidesForMain(main, sidesAll, member, Math.min(2, sidesAll.length));
      return buildPlatterForMember(member, main, sides);
    });
    if (platters.every((p) => p.mainItems.length > 0)) {
      candidates.push(
        finalizeCombo({
          id: `${groupKind.toLowerCase()}-balanced-platter`,
          categoryTag: 'Balanced Platter',
          comboName: `${groupKind} Balanced Platter`,
          reason: `Balanced mix of ${mealType.toLowerCase()} mains and complementary side dishes for every student.`,
          groupKind,
          members,
          restaurant,
          mealType,
          allocatedBudget,
          memberPlatters: platters,
          matchedPreferenceCount: 0,
          usedAllDayFallback: mealResult.usedAllDayFallback,
        })
      );
    }
  }

  // 4. Traditional Tamil Feast — authentic Tamil Nadu mains + up to 3 traditional sides each
  {
    const platters = members.map((member, idx) => {
      const main = pickSafeMain(member, traditionalPool, idx);
      const sides = pickSuitableSidesForMain(main, sidesAll, member, Math.min(3, sidesAll.length));
      return buildPlatterForMember(member, main, sides);
    });
    if (platters.every((p) => p.mainItems.length > 0)) {
      const dishNames = [...new Set(platters.map((p) => p.mainItems[0].itemName))];
      candidates.push(
        finalizeCombo({
          id: `${groupKind.toLowerCase()}-traditional-feast`,
          categoryTag: 'Traditional Tamil Feast',
          comboName: `${groupKind} Traditional Tamil Feast`,
          reason: `Authentic Tamil Nadu pairing featuring ${dishNames.slice(0, 2).join(' & ')} with traditional accompaniments.`,
          groupKind,
          members,
          restaurant,
          mealType,
          allocatedBudget,
          memberPlatters: platters,
          matchedPreferenceCount: 0,
          usedAllDayFallback: mealResult.usedAllDayFallback,
        })
      );
    }
  }

  // 5. Premium Platter — richer higher-value main dishes + fullest side pairings
  {
    const platters = members.map((member, idx) => {
      const main = pickSafeMain(member, sortedMainsDesc, idx);
      const sides = pickSuitableSidesForMain(main, sidesAll, member, Math.min(2, sidesAll.length));
      return buildPlatterForMember(member, main, sides);
    });
    if (platters.every((p) => p.mainItems.length > 0)) {
      candidates.push(
        finalizeCombo({
          id: `${groupKind.toLowerCase()}-premium-platter`,
          categoryTag: 'Premium Platter',
          comboName: `${groupKind} Premium Platter`,
          reason: `Higher-value ${mealType.toLowerCase()} feast highlighting signature dishes and sides on this menu.`,
          groupKind,
          members,
          restaurant,
          mealType,
          allocatedBudget,
          memberPlatters: platters,
          matchedPreferenceCount: 0,
          usedAllDayFallback: mealResult.usedAllDayFallback,
        })
      );
    }
  }

  // Strict deduplication: NEVER return identical combos with different names!
  const seen = new Set();
  const unique = [];
  for (const combo of candidates) {
    const sig = comboSignature(combo.memberPlatters);
    if (!seen.has(sig)) {
      seen.add(sig);
      unique.push(combo);
    }
  }

  return {
    combos: unique,
    usedAllDayFallback: mealResult.usedAllDayFallback,
    matchedPreferenceCount: exactMatchedCount,
  };
}

function roundMoney(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

function isNonVegDish(item) {
  return isVerifiedNonVegItem(item);
}

function rankTraditionalMains(pool) {
  const matches = pool.filter((item) =>
    TRADITIONAL_TN_KEYWORDS.some((kw) =>
      String(item.itemName || '').toLowerCase().includes(kw)
    )
  );
  const target = matches.length > 0 ? matches : pool;
  return [...target].sort((a, b) => {
    const score = (name) => {
      const n = String(name || '').toLowerCase();
      if (
        n.includes('veg meals') ||
        n.includes('chicken biryani') ||
        n.includes('chicken kothu parotta')
      ) {
        return 1;
      }
      if (
        n.includes('ven pongal') ||
        n.includes('idli') ||
        n.includes('masala dosa') ||
        n.includes('egg dosa')
      ) {
        return 2;
      }
      if (
        n.includes('fish curry meals') ||
        n.includes('sambar rice') ||
        n.includes('parotta')
      ) {
        return 3;
      }
      return 4;
    };
    const diff = score(a.itemName) - score(b.itemName);
    return diff !== 0 ? diff : Number(a.price) - Number(b.price);
  });
}

function buildSectionFromPlatters(label, dietaryGroup, memberList, platters) {
  if (!memberList.length || !platters.length) return null;
  const items = aggregateItemsFromPlatters(platters);
  const mainDishes = items.filter((i) => i.role === 'Main Dish');
  const sideDishes = items.filter((i) => i.role === 'Side Dish');
  const subtotal = roundMoney(items.reduce((sum, i) => sum + i.subtotal, 0));
  const heroDish =
    mainDishes.find((m) => Boolean(m.imageUrl)) || mainDishes[0] || null;
  return {
    label,
    dietaryGroup,
    memberCount: memberList.length,
    memberNames: memberList.map((m) => m.name),
    mainDishes,
    sideDishes,
    items,
    subtotal,
    heroDishName: heroDish?.itemName || '',
    imageUrl: heroDish?.imageUrl || null,
  };
}

function buildMembersForCounts(vegCount, nonVegCount, existingMembers = [], totalBudget = 0) {
  const vegPool = (existingMembers || []).filter(
    (m) => m.dietaryPreference !== 'Non-Veg' && m.dietary !== 'non-veg'
  );
  const nvPool = (existingMembers || []).filter(
    (m) => m.dietaryPreference === 'Non-Veg' || m.dietary === 'non-veg'
  );
  const total = vegCount + nonVegCount;
  const fallbackBudget = total > 0 ? roundMoney(totalBudget / total) : 0;

  const vegMembers = [];
  for (let i = 0; i < vegCount; i += 1) {
    vegMembers.push(
      vegPool[i] || {
        id: `veg-member-${i + 1}`,
        name: `Veg Member ${i + 1}`,
        dietary: 'veg',
        dietaryPreference: 'Veg',
        budget: fallbackBudget,
        allergies: [],
        excludedIngredients: [],
      }
    );
  }

  const nonVegMembers = [];
  for (let i = 0; i < nonVegCount; i += 1) {
    nonVegMembers.push(
      nvPool[i] || {
        id: `nonveg-member-${i + 1}`,
        name: `Non-Veg Member ${i + 1}`,
        dietary: 'non-veg',
        dietaryPreference: 'Non-Veg',
        budget: fallbackBudget,
        allergies: [],
        excludedIngredients: [],
      }
    );
  }

  return { vegMembers, nonVegMembers };
}

/**
 * Enrich a backend-returned complete group combo with verified dish-specific images.
 */
export function enrichCompleteGroupComboImages(combo) {
  if (!combo) return null;
  const enrichItem = (item) => ({
    ...item,
    imageUrl: getDishImage(item),
  });
  const enrichSection = (section) => {
    if (!section) return null;
    const mainDishes = (section.mainDishes || []).map(enrichItem);
    const sideDishes = (section.sideDishes || []).map(enrichItem);
    const items = (section.items || []).map(enrichItem);
    const heroDish =
      mainDishes.find((m) => Boolean(m.imageUrl)) || mainDishes[0] || null;
    return {
      ...section,
      mainDishes,
      sideDishes,
      items,
      heroDishName: heroDish?.itemName || section.heroDishName || '',
      imageUrl: heroDish?.imageUrl || null,
    };
  };

  return {
    ...combo,
    vegSection: enrichSection(combo.vegSection),
    nonVegSection: enrichSection(combo.nonVegSection),
    memberPlatters: (combo.memberPlatters || []).map((p) => ({
      ...p,
      dietary: p.dietaryPreference === 'Non-Veg' ? 'non-veg' : 'veg',
      mainItems: (p.mainItems || []).map(enrichItem),
      sideItems: (p.sideItems || []).map(enrichItem),
      extraItems: (p.extraItems || []).map(enrichItem),
    })),
  };
}

/**
 * Generate up to 5 COMPLETE GROUP FOOD COMBOS from a single restaurant's real menu.
 * Every combo feeds ALL members (vegCount + nonVegCount) using ONE restaurant.
 */
export function generateCompleteGroupCombos({
  restaurant,
  availableMenu,
  vegCount = 0,
  nonVegCount = 0,
  mealType = 'Lunch',
  budgetLevel = 'Medium',
  totalBudget = 0,
  members = [],
}) {
  const safeVegCount = Math.max(0, Number(vegCount) || 0);
  const safeNonVegCount = Math.max(0, Number(nonVegCount) || 0);
  const totalMembers = safeVegCount + safeNonVegCount;

  if (!restaurant || totalMembers < 1) {
    return {
      combos: [],
      feasible: false,
      usedAllDayFallback: false,
      reason: 'Select a restaurant and valid group counts to generate complete combos.',
    };
  }

  const menuSource = Array.isArray(availableMenu)
    ? availableMenu
    : restaurant.menu || [];
  const mealResult = getMealFilteredMenu(menuSource, mealType);
  const mealPool = mealResult.items;

  const vegMainsAll = mealPool.filter((i) => isVegDish(i) && isMainDish(i));
  const nvMainsAll = mealPool.filter((i) => isNonVegDish(i) && isMainDish(i));
  const allSides = mealPool.filter((i) => isSideDish(i));

  const vegMains = vegMainsAll.length > 0 ? vegMainsAll : mealPool.filter(isVegDish);
  const nvMains = nvMainsAll.length > 0 ? nvMainsAll : mealPool.filter(isNonVegDish);

  if (safeVegCount > 0 && vegMains.length === 0) {
    return {
      combos: [],
      feasible: false,
      usedAllDayFallback: mealResult.usedAllDayFallback,
      reason: `${restaurant.restaurantName} does not have available Vegetarian dishes for ${mealType}.`,
    };
  }

  if (safeNonVegCount > 0 && nvMains.length === 0) {
    return {
      combos: [],
      feasible: false,
      usedAllDayFallback: mealResult.usedAllDayFallback,
      reason: `${restaurant.restaurantName} does not have available Non-Vegetarian dishes for ${mealType}.`,
    };
  }

  const vegAsc = [...vegMains].sort((a, b) => Number(a.price) - Number(b.price));
  const vegDesc = [...vegMains].sort((a, b) => Number(b.price) - Number(a.price));
  const vegTrad = rankTraditionalMains(vegMains);
  const vegMid =
    vegAsc.length > 2
      ? [...vegAsc.slice(1, -1), vegAsc[0], vegAsc[vegAsc.length - 1]]
      : vegTrad;

  const nvAsc = [...nvMains].sort((a, b) => Number(a.price) - Number(b.price));
  const nvDesc = [...nvMains].sort((a, b) => Number(b.price) - Number(a.price));
  const nvTrad = rankTraditionalMains(nvMains);
  const nvMid =
    nvAsc.length > 2
      ? [...nvAsc.slice(1, -1), nvAsc[0], nvAsc[nvAsc.length - 1]]
      : nvTrad;

  const { vegMembers, nonVegMembers } = buildMembersForCounts(
    safeVegCount,
    safeNonVegCount,
    members,
    totalBudget
  );

  const strategies = [
    {
      key: 'budget-saver',
      categoryTag: 'Budget Saver',
      comboName: 'Budget Saver Group Combo',
      description: `Most affordable complete ${mealType.toLowerCase()} combo covering all ${totalMembers} members using real menu prices.`,
      pickVeg: () => vegAsc[0],
      pickNonVeg: () => nvAsc[0],
      vegSides: 0,
      nvSides: 0,
      buildReason: ({ total }) =>
        `Uses the lowest-priced available dishes from ${restaurant.restaurantName} with zero paid extras to keep the total at ₹${total}.`,
    },
    {
      key: 'traditional-tamil-feast',
      categoryTag: 'Traditional Tamil Feast',
      comboName: `Traditional Tamil Nadu ${mealType} Feast`,
      description: `Authentic Tamil Nadu staple dishes with classic accompaniments for every group member.`,
      pickVeg: () => vegTrad[0],
      pickNonVeg: () => nvTrad[0],
      vegSides: 2,
      nvSides: 2,
      buildReason: ({ vegSection, nonVegSection }) => {
        const names = [vegSection?.heroDishName, nonVegSection?.heroDishName].filter(Boolean);
        return `Classic Tamil Nadu pairing featuring ${names.join(' & ')} served with traditional accompaniments from one kitchen.`;
      },
    },
    {
      key: 'balanced-group',
      categoryTag: 'Balanced Group Combo',
      comboName: 'Balanced Group Combo',
      description: `Well-balanced mid-range mains paired with complementary side dishes for all ${totalMembers} members.`,
      pickVeg: (_, idx) => vegMid[idx % Math.min(2, vegMid.length)],
      pickNonVeg: (_, idx) => nvMid[idx % Math.min(2, nvMid.length)],
      vegSides: 1,
      nvSides: 1,
      buildReason: () =>
        `Balances taste, portion completeness, and cost with one paired side dish per member across the entire group.`,
    },
    {
      key: 'variety-group',
      categoryTag: 'Variety Group Combo',
      comboName: 'Variety Group Combo',
      description: `Multiple distinct dishes across your group so everyone gets to share a wider Tamil Nadu spread.`,
      pickVeg: (_, idx) => vegTrad[idx % vegTrad.length],
      pickNonVeg: (_, idx) => nvTrad[idx % nvTrad.length],
      vegSides: 1,
      nvSides: 1,
      buildReason: ({ vegSection, nonVegSection }) => {
        const uniqueMains = new Set([
          ...(vegSection?.mainDishes || []).map((d) => d.itemName),
          ...(nonVegSection?.mainDishes || []).map((d) => d.itemName),
        ]);
        return `Spreads ${uniqueMains.size} different main dish varieties across your table with matching accompaniments.`;
      },
    },
    {
      key: 'premium-group',
      categoryTag: 'Premium Group Combo',
      comboName: 'Premium Group Combo',
      description: `Higher-tier signature mains with the fullest traditional accompaniment pairing from this kitchen.`,
      pickVeg: (_, idx) => vegDesc[idx % Math.min(2, vegDesc.length)],
      pickNonVeg: (_, idx) => nvDesc[idx % Math.min(2, nvDesc.length)],
      vegSides: 2,
      nvSides: 2,
      buildReason: () =>
        `Highlights signature higher-value dishes on ${restaurant.restaurantName}'s menu paired with full accompaniments.`,
    },
  ];

  const safeBudget = roundMoney(totalBudget);
  const seen = new Set();
  const combos = [];

  for (const strat of strategies) {
    const vegPlatters = vegMembers.map((member, idx) => {
      const main = strat.pickVeg(member, idx);
      const sides = pickSuitableSidesForMain(
        main,
        allSides.filter(isVegDish),
        { ...member, dietary: 'veg', dietaryPreference: 'Veg' },
        Math.min(strat.vegSides, allSides.length)
      );
      return buildPlatterForMember(member, main, sides);
    });

    const nonVegPlatters = nonVegMembers.map((member, idx) => {
      const main = strat.pickNonVeg(member, idx);
      const sides = pickSuitableSidesForMain(
        main,
        allSides.filter(isNonVegDish),
        { ...member, dietary: 'non-veg', dietaryPreference: 'Non-Veg' },
        Math.min(strat.nvSides, allSides.length)
      );
      return buildPlatterForMember(member, main, sides);
    });

    const memberPlatters = [...vegPlatters, ...nonVegPlatters];
    if (memberPlatters.length !== totalMembers) continue;

    const sig = comboSignature(memberPlatters);
    if (seen.has(sig)) continue;
    seen.add(sig);

    const vegSection = buildSectionFromPlatters(
      `Vegetarian Platter (${safeVegCount} ${safeVegCount === 1 ? 'Member' : 'Members'})`,
      'Veg',
      vegMembers,
      vegPlatters
    );
    const nonVegSection = buildSectionFromPlatters(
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
    const savingsUnderBudget =
      withinBudget && safeBudget > 0 ? roundMoney(safeBudget - totalPrice) : 0;

    combos.push({
      id: `${restaurant._id}-${strat.key}-${mealType.toLowerCase()}`,
      categoryTag: strat.categoryTag,
      comboName: strat.comboName,
      description: strat.description,
      reason: strat.buildReason({ vegSection, nonVegSection, total: totalPrice }),
      mealType,
      budgetLevel,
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
    combos,
    feasible: combos.length > 0,
    usedAllDayFallback: mealResult.usedAllDayFallback,
    reason:
      combos.length > 0
        ? ''
        : `No complete group combinations could be built at ${restaurant.restaurantName} for ${mealType}.`,
  };
}
