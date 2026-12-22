/**
 * Strict Two-Category Dietary Verification & Separation Rules for ComboCrew.
 *
 * Non-negotiable rules:
 * - Veg members can ONLY receive verified Vegetarian (Veg/Vegan) items.
 * - Non-Veg members can ONLY receive verified Non-Vegetarian items (eggs count as Non-Veg).
 * - Vegetarian side dishes (Sambar, Pickle, Poriyal, Rasam, Kootu, Chutney, Veg Kurma,
 *   Gobi 65, Paneer 65, Mushroom 65, Potato Fry, etc.) are NEVER allowed for Non-Veg members.
 * - Items with missing, unclear, or contradictory dietary classification return 'UNKNOWN'
 *   and are hidden from both sections and rejected by backend APIs until verified.
 * - No common/shared side dishes are allowed across dietary categories.
 */

const NON_VEG_KEYWORDS = [
  'chicken',
  'mutton',
  'lamb',
  'goat',
  'beef',
  'pork',
  'fish',
  'prawn',
  'shrimp',
  'crab',
  'squid',
  'egg',
  'omelette',
  'kalakki',
  'meat',
  'seafood',
  'anchovy',
  'keema',
  'bacon',
  'ham',
  'turkey',
  'duck',
  'tuna',
  'salmon',
  'karuvadu',
];

// Explicit vegetarian dish/side names prohibited inside Non-Veg sections
const STRICT_VEG_SIDE_NAMES = [
  'sambar',
  'pickle',
  'poriyal',
  'rasam',
  'kootu',
  'chutney',
  'veg kurma',
  'vegetable kurma',
  'gobi 65',
  'paneer 65',
  'mushroom 65',
  'baby corn 65',
  'gobi manchurian',
  'paneer manchurian',
  'mushroom pepper fry',
  'veg cutlet',
  'potato fry',
  'paneer butter masala',
  'appalam',
  'curd',
  'onion raita',
  'raita',
  'brinjal curry',
  'salna',
  'medu vada',
  'vada',
];

function containsNonVegKeyword(text = '') {
  const lower = String(text || '').toLowerCase();
  return NON_VEG_KEYWORDS.some((kw) => {
    const pattern = new RegExp(`\\b${kw}\\b`, 'i');
    return pattern.test(lower);
  });
}

function isProhibitedVegSideName(itemName = '') {
  const lower = String(itemName || '').trim().toLowerCase();
  if (!lower) return false;
  if (containsNonVegKeyword(lower)) return false;
  return STRICT_VEG_SIDE_NAMES.some((kw) => lower === kw || lower.includes(kw));
}

/**
 * Determine verified dietary status strictly from restaurant-provided metadata
 * and ingredient cross-checks.
 *
 * Returns: 'Veg' | 'Non-Veg' | 'UNKNOWN'
 */
function classifyDietaryStatus(item) {
  if (!item || typeof item !== 'object') return 'UNKNOWN';

  const rawDiet = String(item.dietaryType || '').trim();
  const ingredients = Array.isArray(item.ingredients)
    ? item.ingredients.filter(Boolean).map((i) => String(i).trim())
    : [];
  const ingredientsText = ingredients.join(' ');
  const itemName = String(item.itemName || '').trim();

  // Missing or unsupported dietary label -> UNKNOWN (never guess!)
  if (rawDiet !== 'Veg' && rawDiet !== 'Vegan' && rawDiet !== 'Non-Veg') {
    return 'UNKNOWN';
  }

  // Contradiction check: labeled Veg/Vegan, yet ingredients or name clearly indicate meat/egg/seafood
  if (rawDiet === 'Veg' || rawDiet === 'Vegan') {
    if (containsNonVegKeyword(ingredientsText) || containsNonVegKeyword(itemName)) {
      return 'UNKNOWN';
    }
    return 'Veg';
  }

  // Labeled Non-Veg: reject contradictory pure-veg side names without any non-veg ingredients
  if (rawDiet === 'Non-Veg') {
    if (isProhibitedVegSideName(itemName) && !containsNonVegKeyword(ingredientsText)) {
      return 'UNKNOWN';
    }
    return 'Non-Veg';
  }

  return 'UNKNOWN';
}

function normalizeMemberCategory(dietaryPreference) {
  const lower = String(dietaryPreference || '').trim().toLowerCase();
  if (lower === 'non-veg' || lower === 'nonveg') return 'Non-Veg';
  if (lower === 'veg' || lower === 'vegetarian' || lower === 'vegan') return 'Veg';
  if (lower === 'flexible') return 'Flexible';
  return 'UNKNOWN';
}

/**
 * Strict two-way dietary compatibility validation.
 * Veg members -> 'Veg' only.
 * Non-Veg members -> 'Non-Veg' only.
 * 'UNKNOWN' items -> rejected for everyone.
 */
function checkStrictDietaryMatch(item, memberDietary, memberName = 'Member') {
  if (!item) {
    return { allowed: false, status: 'UNKNOWN', reason: 'Menu item not found.' };
  }

  const itemName = item.itemName || 'this item';
  const status = classifyDietaryStatus(item);

  if (status === 'UNKNOWN') {
    return {
      allowed: false,
      status,
      reason: `"${itemName}" has missing or unclear dietary classification and cannot be selected until verified.`,
    };
  }

  const memberCat = normalizeMemberCategory(memberDietary);

  if (memberCat === 'Veg') {
    if (status !== 'Veg') {
      return {
        allowed: false,
        status,
        reason: `Dietary mismatch: Vegetarian member ${memberName} cannot select Non-Veg item "${itemName}".`,
      };
    }
    return { allowed: true, status, reason: '' };
  }

  if (memberCat === 'Non-Veg') {
    if (status !== 'Non-Veg') {
      return {
        allowed: false,
        status,
        reason: `Strict dietary separation: Non-Veg member ${memberName} cannot receive vegetarian item "${itemName}". Only verified non-vegetarian items are allowed in the Non-Veg platter.`,
      };
    }
    return { allowed: true, status, reason: '' };
  }

  if (memberCat === 'Flexible') {
    return { allowed: true, status, reason: '' };
  }

  return {
    allowed: false,
    status,
    reason: `Member ${memberName} has an unverified dietary category.`,
  };
}

module.exports = {
  NON_VEG_KEYWORDS,
  STRICT_VEG_SIDE_NAMES,
  containsNonVegKeyword,
  isProhibitedVegSideName,
  classifyDietaryStatus,
  normalizeMemberCategory,
  checkStrictDietaryMatch,
};
