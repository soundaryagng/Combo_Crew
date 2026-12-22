/**
 * Strict Dish-Specific Image Resolver for ComboCrew.
 *
 * Rules:
 * - Returns an image URL ONLY when there is a genuine, dish-specific match.
 * - Never returns generic fallback photos (e.g., hero-feast.jpg).
 * - Never shows a non-veg dish photo for a vegetarian dish.
 * - Never shows biryani imagery for curries, lassi, or unrelated dishes.
 * - Returns null when no verified matching photo exists so DishVisual renders
 *   a clean icon + dish-name card instead.
 */

const EXACT_DISH_IMAGE_RULES = [
  // Authentic Tamil Nadu generated dish photos (public/images/dishes/)
  {
    src: '/images/dishes/chicken-biryani.jpg',
    test: (name, isVeg) => !isVeg && name.includes('chicken') && name.includes('biryani'),
  },
  {
    src: '/images/dishes/kothu-parotta.jpg',
    test: (name, isVeg) => !isVeg && name.includes('chicken') && name.includes('kothu parotta'),
  },
  {
    src: '/images/dishes/parotta.jpg',
    test: (name) =>
      name === 'parotta' ||
      name === 'malabar parotta' ||
      name === 'madurai parotta' ||
      name === 'parotta with veg kurma' ||
      name === 'parotta with salna',
  },
  {
    src: '/images/dishes/veg-meals.jpg',
    test: (name, isVeg) =>
      isVeg &&
      (name.includes('veg meals') ||
        name === 'south indian meals' ||
        name === 'tamil nadu meals' ||
        name === 'variety rice meals'),
  },
  {
    src: '/images/dishes/masala-dosa.jpg',
    test: (name, isVeg) => isVeg && name === 'masala dosa',
  },
  {
    src: '/images/dishes/egg-dosa.jpg',
    test: (name, isVeg) => !isVeg && name === 'egg dosa',
  },
  {
    src: '/images/dishes/pongal.jpg',
    test: (name, isVeg) => isVeg && (name === 'pongal' || name === 'ven pongal'),
  },
  {
    src: '/images/dishes/idli.jpg',
    test: (name, isVeg) =>
      isVeg &&
      (name === 'idli' ||
        name === 'mini idli' ||
        name === 'sambar idli' ||
        name === 'podi idli'),
  },

  // Existing verified category-accurate photos ONLY for matching dish names
  {
    src: '/images/combo-biryani.jpg',
    test: (name) => name.includes('paneer tikka dum biryani') || name.includes('hyderabadi chicken dum biryani'),
  },
  {
    src: '/images/combo-bowls.jpg',
    test: (name) =>
      name.includes('hakka bowl') ||
      name.includes('momos & fried rice') ||
      name.includes('teriyaki bowl') ||
      name.includes('momo') ||
      name.includes('noodle box'),
  },
  {
    src: '/images/combo-burgers.jpg',
    test: (name) => name.includes('burger') && !name.includes('biryani'),
  },
  {
    src: '/images/combo-pizza.jpg',
    test: (name) => name.includes('pizza'),
  },
];

// Explicit allowlist of local dish image files that exist on disk
const TRUSTED_LOCAL_IMAGES = new Set([
  '/images/dishes/idli.jpg',
  '/images/dishes/masala-dosa.jpg',
  '/images/dishes/egg-dosa.jpg',
  '/images/dishes/pongal.jpg',
  '/images/dishes/veg-meals.jpg',
  '/images/dishes/chicken-biryani.jpg',
  '/images/dishes/parotta.jpg',
  '/images/dishes/kothu-parotta.jpg',
  '/images/combo-biryani.jpg',
  '/images/combo-bowls.jpg',
  '/images/combo-burgers.jpg',
  '/images/combo-pizza.jpg',
]);

/**
 * Resolve a strictly verified image URL for a menu item or dish name.
 * Returns null if no exact matching photo exists.
 */
export function resolveDishImage(item) {
  if (!item) return null;

  const rawName =
    typeof item === 'string'
      ? item
      : String(item.itemName || item.name || '');
  const cleanName = rawName.trim().toLowerCase();
  if (!cleanName) return null;

  const dietaryRaw = String(
    (typeof item === 'object' && (item.dietaryType || item.dietary)) || ''
  )
    .trim()
    .toLowerCase();
  const isNonVeg = dietaryRaw === 'non-veg' || dietaryRaw === 'nonveg';
  const isVeg = !isNonVeg;

  // 1. Prefer strict dish-specific rule match first (prevents stale/mismatched DB imageUrls like Dal -> biryani.jpg)
  const rule = EXACT_DISH_IMAGE_RULES.find((r) => r.test(cleanName, isVeg));
  if (rule) return rule.src;

  // 2. Accept an explicit external URL or trusted local path ONLY if it isn't a generic placeholder
  const rawUrl = typeof item === 'object' ? String(item.imageUrl || '').trim() : '';
  if (!rawUrl) return null;
  if (rawUrl.includes('hero-feast')) return null;

  // Reject mismatched legacy DB URLs where a non-biryani dish points to combo-biryani.jpg
  if (rawUrl.includes('combo-biryani') && !cleanName.includes('biryani')) return null;
  if (rawUrl.includes('combo-burgers') && !(cleanName.includes('burger') || cleanName.includes('wrap') || cleanName.includes('roll'))) {
    return null;
  }

  if (TRUSTED_LOCAL_IMAGES.has(rawUrl)) return rawUrl;
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;

  return null;
}
