/**
 * Strict Two-Category Dietary Verification & Separation Rules (Frontend).
 *
 * Mirrors backend/utils/dietaryRules.js exactly:
 * - Veg members can ONLY see & select verified Vegetarian (Veg/Vegan) items.
 * - Non-Veg members can ONLY see & select verified Non-Vegetarian items (eggs count as Non-Veg).
 * - Vegetarian side dishes (Sambar, Pickle, Poriyal, Rasam, Kootu, Chutney, Veg Kurma,
 *   Gobi 65, Paneer 65, Mushroom 65, Potato Fry, etc.) NEVER appear in Non-Veg sections.
 * - Items with missing, unclear, or contradictory dietary classification return 'UNKNOWN'
 *   and are hidden from both sections until verified.
 */

export const NON_VEG_KEYWORDS = [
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

export const STRICT_VEG_SIDE_NAMES = [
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

export function containsNonVegKeyword(text = '') {
  const lower = String(text || '').toLowerCase();
  return NON_VEG_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower));
}

export function isProhibitedVegSideName(itemName = '') {
  const lower = String(itemName || '').trim().toLowerCase();
  if (!lower) return false;
  if (containsNonVegKeyword(lower)) return false;
  return STRICT_VEG_SIDE_NAMES.some((kw) => lower === kw || lower.includes(kw));
}

/**
 * Returns 'Veg' | 'Non-Veg' | 'UNKNOWN'.
 */
export function classifyDietaryStatus(item) {
  if (!item || typeof item !== 'object') return 'UNKNOWN';

  const rawDiet = String(item.dietaryType || '').trim();
  const ingredients = Array.isArray(item.ingredients)
    ? item.ingredients.filter(Boolean).map((i) => String(i).trim())
    : [];
  const ingredientsText = ingredients.join(' ');
  const itemName = String(item.itemName || item.name || '').trim();

  if (rawDiet !== 'Veg' && rawDiet !== 'Vegan' && rawDiet !== 'Non-Veg') {
    return 'UNKNOWN';
  }

  if (rawDiet === 'Veg' || rawDiet === 'Vegan') {
    if (containsNonVegKeyword(ingredientsText) || containsNonVegKeyword(itemName)) {
      return 'UNKNOWN';
    }
    return 'Veg';
  }

  if (rawDiet === 'Non-Veg') {
    if (isProhibitedVegSideName(itemName) && !containsNonVegKeyword(ingredientsText)) {
      return 'UNKNOWN';
    }
    return 'Non-Veg';
  }

  return 'UNKNOWN';
}

export function isVerifiedVegItem(item) {
  return classifyDietaryStatus(item) === 'Veg';
}

export function isVerifiedNonVegItem(item) {
  return classifyDietaryStatus(item) === 'Non-Veg';
}

export function checkStrictDietaryMatch(item, memberDietary) {
  const status = classifyDietaryStatus(item);
  const itemName = item?.itemName || item?.name || 'this item';

  if (status === 'UNKNOWN') {
    return {
      allowed: false,
      status,
      reason: `"${itemName}" has unverified dietary classification and is hidden until verified.`,
    };
  }

  const normalized = String(memberDietary || '').trim().toLowerCase();
  const isNonVegMember = normalized === 'non-veg' || normalized === 'nonveg';

  if (isNonVegMember) {
    if (status !== 'Non-Veg') {
      return {
        allowed: false,
        status,
        reason: `Non-Veg platters only allow verified non-vegetarian items. "${itemName}" is vegetarian.`,
      };
    }
    return { allowed: true, status, reason: '' };
  }

  if (status !== 'Veg') {
    return {
      allowed: false,
      status,
      reason: `Vegetarian restriction: "${itemName}" is Non-Veg.`,
    };
  }

  return { allowed: true, status, reason: '' };
}
