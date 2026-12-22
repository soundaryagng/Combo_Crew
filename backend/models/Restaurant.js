const mongoose = require('mongoose');
const { checkStrictDietaryMatch } = require('../utils/dietaryRules');

/**
 * Normalize string arrays (ingredients, allergens, cuisineTypes) by
 * trimming whitespace, removing empty entries, and deduplicating values.
 */
function normalizeStringList(values) {
  if (!Array.isArray(values)) return [];
  const cleaned = values
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
  return [...new Set(cleaned)];
}

/**
 * Embedded Menu Item Schema
 * Each restaurant owns its own menu items so every group order stays within one kitchen.
 */
const menuItemSchema = new mongoose.Schema(
  {
    itemName: {
      type: String,
      required: [true, 'Menu item name is required'],
      trim: true,
      minlength: [2, 'Menu item name must be at least 2 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      required: [true, 'Menu item category is required'],
      trim: true,
    },
    dietaryType: {
      type: String,
      required: [true, 'Dietary type is required'],
      enum: {
        values: ['Veg', 'Non-Veg', 'Vegan'],
        message: 'Dietary type must be Veg, Non-Veg, or Vegan',
      },
    },
    price: {
      type: Number,
      required: [true, 'Menu item price is required'],
      min: [0, 'Menu item price cannot be negative'],
      validate: {
        validator: Number.isFinite,
        message: 'Menu item price must be a valid number',
      },
    },
    available: {
      type: Boolean,
      default: true,
    },
    ingredients: {
      type: [String],
      default: [],
      set: normalizeStringList,
    },
    allergens: {
      type: [String],
      default: [],
      set: normalizeStringList,
    },
    spiceLevel: {
      type: String,
      enum: {
        values: ['Mild', 'Medium', 'Spicy', ''],
        message: 'Spice level must be Mild, Medium, or Spicy',
      },
      default: '',
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    mealTypes: {
      type: [String],
      default: [],
      set: normalizeStringList,
    },
    itemRole: {
      type: String,
      enum: {
        values: ['Main Dish', 'Side Dish', 'Drink', 'Dessert', ''],
        message: 'Item role must be Main Dish, Side Dish, Drink, or Dessert',
      },
      default: '',
    },
  },
  { _id: true }
);

/**
 * Restaurant Schema
 * Stores restaurant details and an embedded array of menu items.
 */
const restaurantSchema = new mongoose.Schema({
  restaurantName: {
    type: String,
    required: [true, 'Restaurant name is required'],
    trim: true,
    minlength: [2, 'Restaurant name must be at least 2 characters'],
  },
  description: {
    type: String,
    trim: true,
    default: '',
  },
  location: {
    type: String,
    required: [true, 'Restaurant location is required'],
    trim: true,
  },
  cuisineTypes: {
    type: [String],
    default: [],
    set: normalizeStringList,
    validate: {
      validator: (arr) => Array.isArray(arr) && arr.length > 0,
      message: 'Restaurant must have at least one cuisine type',
    },
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  menu: {
    type: [menuItemSchema],
    default: [],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

/**
 * Return only currently available menu items.
 * Unavailable items are never treated as available.
 */
restaurantSchema.methods.getAvailableMenuItems = function () {
  return this.menu.filter((item) => item.available === true);
};

/**
 * Check whether a specific menu item is safe and compatible for a given group member.
 * Safety rules:
 * 1. Item must exist and be available (available === true).
 * 2. Dietary preference must be compatible (Veg members cannot receive Non-Veg items).
 * 3. Allergies and excludedIngredients are checked explicitly against item allergens
 *    and ingredients—dietary category alone never guarantees allergy safety.
 */
restaurantSchema.methods.isItemSafeForMember = function (menuItemOrId, member) {
  const item =
    typeof menuItemOrId === 'object' && menuItemOrId !== null && menuItemOrId.itemName
      ? menuItemOrId
      : this.menu.id(menuItemOrId);

  if (!item) {
    return { safe: false, reasons: ['Menu item does not belong to this restaurant.'] };
  }

  const reasons = [];

  if (!this.isActive) {
    reasons.push('Restaurant is currently inactive.');
  }

  if (item.available !== true) {
    reasons.push(`"${item.itemName}" is currently unavailable.`);
  }

  // Strict two-way dietary compatibility check (Veg->Veg only, Non-Veg->Non-Veg only, UNKNOWN rejected)
  const dietaryCheck = checkStrictDietaryMatch(item, member.dietaryPreference, member.name);
  if (!dietaryCheck.allowed) {
    reasons.push(dietaryCheck.reason);
  }

  // Explicit allergen and excluded ingredient checks (never assume safe by dietaryType alone)
  const itemAllergens = (item.allergens || []).map((a) => a.toLowerCase());
  const itemIngredients = (item.ingredients || []).map((i) => i.toLowerCase());
  const combinedTerms = [...new Set([...itemAllergens, ...itemIngredients])];

  const memberAllergies = (member.allergies || []).map((a) => a.trim().toLowerCase()).filter(Boolean);
  for (const allergy of memberAllergies) {
    const hasAllergen = combinedTerms.some(
      (term) => term.includes(allergy) || allergy.includes(term)
    );
    if (hasAllergen) {
      reasons.push(
        `Allergy alert for ${member.name}: "${item.itemName}" lists "${allergy}" in allergens/ingredients.`
      );
    }
  }

  const excluded = (member.excludedIngredients || [])
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  for (const ingredient of excluded) {
    const hasExcluded = combinedTerms.some(
      (term) => term.includes(ingredient) || ingredient.includes(term)
    );
    if (hasExcluded) {
      reasons.push(
        `Excluded ingredient alert for ${member.name}: "${item.itemName}" contains "${ingredient}".`
      );
    }
  }

  return {
    safe: reasons.length === 0,
    reasons,
  };
};

module.exports = mongoose.model('Restaurant', restaurantSchema);
