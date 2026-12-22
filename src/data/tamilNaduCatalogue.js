/**
 * Tamil Nadu Meal-Wise Food Catalogue for ComboCrew Preferences.
 *
 * IMPORTANT:
 * - This catalogue defines supported Tamil Nadu main-dish preference categories
 *   organized strictly by Meal Type (Breakfast, Lunch, Dinner) and Dietary
 *   Preference (Veg, Non-Veg).
 * - It does NOT claim every restaurant serves every dish, and contains NO
 *   fabricated prices, restaurant names, or generic placeholder images.
 * - Side dishes are intentionally excluded here; they are handled in Smart Combos.
 */

export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner'];

function buildEntries(mealType, dietary, items) {
  const seen = new Set();
  const out = [];
  items.forEach((raw) => {
    const name = raw.trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    const slug = key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    out.push({
      id: `${mealType.toLowerCase()}-${dietary.toLowerCase()}-${slug}`,
      name,
      mealType,
      dietary, // 'Veg' | 'Non-Veg'
    });
  });
  return out;
}

export const TAMIL_NADU_CATALOGUE = {
  Breakfast: {
    Veg: buildEntries('Breakfast', 'Veg', [
      'Idli',
      'Mini Idli',
      'Sambar Idli',
      'Podi Idli',
      'Plain Dosa',
      'Masala Dosa',
      'Ghee Dosa',
      'Onion Dosa',
      'Podi Dosa',
      'Kal Dosa',
      'Set Dosa',
      'Rava Dosa',
      'Wheat Dosa',
      'Pongal',
      'Ven Pongal',
      'Poori',
      'Chapati',
      'Upma',
      'Rava Upma',
      'Semiya Upma',
      'Idiyappam',
      'Appam',
      'Puttu',
      'Kuzhi Paniyaram',
      'Medu Vada',
      'Sambar Vada',
      'Curd Vada',
    ]),
    'Non-Veg': buildEntries('Breakfast', 'Non-Veg', [
      'Egg Dosa',
      'Kalakki',
      'Omelette',
      'Egg Podimas',
      'Boiled Egg',
      'Egg Appam',
      'Egg Kothu Parotta',
    ]),
  },
  Lunch: {
    Veg: buildEntries('Lunch', 'Veg', [
      'Tamil Nadu Veg Meals',
      'South Indian Meals',
      'Sambar Rice',
      'Rasam Rice',
      'Curd Rice',
      'Lemon Rice',
      'Tamarind Rice / Puliyodarai',
      'Tomato Rice',
      'Coconut Rice',
      'Mint Rice',
      'Curry Leaf Rice',
      'Veg Biryani',
      'Paneer Biryani',
      'Mushroom Biryani',
      'Veg Fried Rice',
      'Chapati with Kurma',
      'Parotta with Veg Kurma',
      'Variety Rice Meals',
    ]),
    'Non-Veg': buildEntries('Lunch', 'Non-Veg', [
      'Chicken Biryani',
      'Mutton Biryani',
      'Egg Biryani',
      'Fish Meals',
      'Fish Curry Meals',
      'Chicken Meals',
      'Chicken Fried Rice',
      'Egg Fried Rice',
      'Chicken 65 with Rice',
      'Chicken Curry with Rice',
      'Mutton Curry with Rice',
      'Fish Fry with Meals',
      'Prawn Biryani',
    ]),
  },
  Dinner: {
    Veg: buildEntries('Dinner', 'Veg', [
      'Idli',
      'Plain Dosa',
      'Masala Dosa',
      'Ghee Dosa',
      'Onion Dosa',
      'Podi Dosa',
      'Kal Dosa',
      'Rava Dosa',
      'Set Dosa',
      'Chapati',
      'Parotta',
      'Veg Kothu Parotta',
      'Idiyappam',
      'Appam',
      'Veg Kurma',
      'Paneer Butter Masala',
      'Gobi Fried Rice',
      'Veg Fried Rice',
      'Veg Noodles',
      'Paneer Fried Rice',
      'Mushroom Fried Rice',
      'Kuzhi Paniyaram',
    ]),
    'Non-Veg': buildEntries('Dinner', 'Non-Veg', [
      'Chicken Parotta',
      'Chicken Kothu Parotta',
      'Egg Kothu Parotta',
      'Chicken Fried Rice',
      'Egg Fried Rice',
      'Chicken Noodles',
      'Egg Noodles',
      'Chicken 65',
      'Chicken Curry with Parotta',
      'Egg Dosa',
      'Omelette',
      'Kalakki',
      'Chicken Biryani',
    ]),
  },
};

/**
 * Get the valid Tamil Nadu main dish options for a meal type and dietary preference.
 * Veg members strictly receive Veg dishes only.
 */
export function getCatalogueDishes(mealType = 'Lunch', dietary = 'Veg') {
  const safeMeal = TAMIL_NADU_CATALOGUE[mealType] ? mealType : 'Lunch';
  const normalizedDiet =
    String(dietary || '').toLowerCase() === 'non-veg' ? 'Non-Veg' : 'Veg';
  return TAMIL_NADU_CATALOGUE[safeMeal][normalizedDiet] || [];
}

/**
 * Look up a dish entry across a given meal type (used for validation).
 */
export function findCatalogueDishById(mealType, dishId) {
  const meal = TAMIL_NADU_CATALOGUE[mealType];
  if (!meal) return null;
  return (
    meal.Veg.find((d) => d.id === dishId) ||
    meal['Non-Veg'].find((d) => d.id === dishId) ||
    null
  );
}

/**
 * Look up a dish entry by display name (case-insensitive) for a meal type & dietary rule.
 * Used to hydrate workflow selections back from MongoDB member.preferredMainDishes.
 */
export function findCatalogueDishByName(mealType, dishName, dietary = 'Veg') {
  const clean = String(dishName || '').trim().toLowerCase();
  if (!clean) return null;
  const list = getCatalogueDishes(mealType, dietary);
  return list.find((d) => d.name.toLowerCase() === clean) || null;
}

/**
 * Return a dish-specific image ONLY if an exact matching dish exists in actual
 * restaurant menu data and carries its own non-empty imageUrl. Never returns
 * a generic placeholder image.
 */
export function findExactDishImage(dishName, availableMenuItems = []) {
  const cleanTarget = String(dishName || '').trim().toLowerCase();
  if (!cleanTarget || !Array.isArray(availableMenuItems)) return null;
  const match = availableMenuItems.find(
    (item) =>
      item &&
      typeof item.itemName === 'string' &&
      item.itemName.trim().toLowerCase() === cleanTarget &&
      typeof item.imageUrl === 'string' &&
      item.imageUrl.trim().length > 0 &&
      !item.imageUrl.includes('hero-feast')
  );
  return match ? match.imageUrl : null;
}
