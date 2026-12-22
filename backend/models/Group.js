const mongoose = require('mongoose');

/**
 * Normalize string arrays (allergies, excludedIngredients, preferredFoodCategories)
 * by trimming spaces, filtering blanks, and removing duplicates.
 */
function normalizeList(values) {
  if (!Array.isArray(values)) return [];
  const cleaned = values
    .map((val) => (typeof val === 'string' ? val.trim() : ''))
    .filter(Boolean);
  return [...new Set(cleaned)];
}

/**
 * Embedded Group Member Schema
 * Stores each student's dietary rule, preferred categories, budget, spice level,
 * allergies, and excluded ingredients.
 */
const memberSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Member name is required'],
      trim: true,
      minlength: [1, 'Member name cannot be empty'],
    },
    dietaryPreference: {
      type: String,
      required: [true, 'Member dietary preference is required'],
      enum: {
        values: ['Veg', 'Non-Veg', 'Flexible'],
        message: 'Dietary preference must be Veg, Non-Veg, or Flexible',
      },
    },
    preferredFoodCategories: {
      type: [String],
      default: [],
      set: normalizeList,
    },
    preferredMainDishes: {
      type: [String],
      default: [],
      set: normalizeList,
    },
    individualBudget: {
      type: Number,
      required: [true, 'Individual budget is required'],
      min: [0, 'Individual budget cannot be negative'],
      validate: {
        validator: Number.isFinite,
        message: 'Individual budget must be a valid number',
      },
    },
    spicePreference: {
      type: String,
      enum: {
        values: ['Mild', 'Medium', 'Spicy'],
        message: 'Spice preference must be Mild, Medium, or Spicy',
      },
      default: 'Medium',
    },
    allergies: {
      type: [String],
      default: [],
      set: normalizeList,
    },
    excludedIngredients: {
      type: [String],
      default: [],
      set: normalizeList,
    },
    assignedDish: {
      menuItemId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },
      itemName: {
        type: String,
        trim: true,
        default: '',
      },
      unitPrice: {
        type: Number,
        min: [0, 'Assigned dish price cannot be negative'],
        default: 0,
      },
      dietaryType: {
        type: String,
        enum: ['Veg', 'Non-Veg', 'Vegan', ''],
        default: '',
      },
      allergens: {
        type: [String],
        default: [],
      },
      allergenWarning: {
        type: String,
        default: '',
      },
    },
  },
  { _id: true }
);

/**
 * Embedded Platter Item Schema (authoritative server-validated snapshot)
 */
const platterItemSchema = new mongoose.Schema(
  {
    menuItemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
    },
    dietaryType: {
      type: String,
      enum: ['Veg', 'Non-Veg', 'Vegan'],
      required: true,
    },
    category: {
      type: String,
      default: '',
      trim: true,
    },
    role: {
      type: String,
      enum: ['Main Dish', 'Side Dish', 'Drink', 'Dessert', 'Extra'],
      default: 'Main Dish',
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 50,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    originalMenuItemId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    originalItemName: {
      type: String,
      default: '',
      trim: true,
    },
    originalUnitPrice: {
      type: Number,
      default: null,
    },
    priceDiff: {
      type: Number,
      default: 0,
    },
    isReplaced: {
      type: Boolean,
      default: false,
    },
    isAdded: {
      type: Boolean,
      default: false,
    },
    allergens: {
      type: [String],
      default: [],
    },
    ingredients: {
      type: [String],
      default: [],
    },
    allergenWarning: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const memberPlatterSchema = new mongoose.Schema(
  {
    memberId: {
      type: String,
      required: true,
    },
    memberName: {
      type: String,
      required: true,
    },
    dietaryPreference: {
      type: String,
      enum: ['Veg', 'Non-Veg', 'Flexible'],
      default: 'Veg',
    },
    mainItems: {
      type: [platterItemSchema],
      default: [],
    },
    sideItems: {
      type: [platterItemSchema],
      default: [],
    },
    extraItems: {
      type: [platterItemSchema],
      default: [],
    },
    platterTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

/**
 * Group Schema
 * Represents a college student ordering group. One group order belongs to one Restaurant.
 */
const groupSchema = new mongoose.Schema({
  groupName: {
    type: String,
    required: [true, 'Group name is required'],
    trim: true,
    minlength: [2, 'Group name must be at least 2 characters'],
  },
  groupCode: {
    type: String,
    required: [true, 'Group code is required'],
    unique: true,
    uppercase: true,
    trim: true,
    minlength: [4, 'Group code must be at least 4 characters'],
  },
  createdBy: {
    type: String,
    required: [true, 'Creator name is required'],
    trim: true,
  },
  members: {
    type: [memberSchema],
    default: [],
    validate: {
      validator: (arr) => Array.isArray(arr) && arr.length <= 12,
      message: 'A group cannot contain more than 12 members',
    },
  },
  totalMembers: {
    type: Number,
    required: [true, 'Total members count is required'],
    min: [2, 'A group must have at least 2 members'],
    max: [12, 'A group cannot exceed 12 members'],
    validate: {
      validator: Number.isInteger,
      message: 'Total members must be a whole number',
    },
  },
  totalBudget: {
    type: Number,
    required: [true, 'Total group budget is required'],
    min: [0, 'Total budget cannot be negative'],
    validate: {
      validator: Number.isFinite,
      message: 'Total budget must be a valid number',
    },
  },
  mealType: {
    type: String,
    enum: {
      values: ['Breakfast', 'Lunch', 'Dinner'],
      message: 'Meal type must be Breakfast, Lunch, or Dinner',
    },
    default: 'Lunch',
  },
  budgetLevel: {
    type: String,
    enum: {
      values: ['Low', 'Medium', 'High', 'Premium'],
      message: 'Budget level must be Low, Medium, High, or Premium',
    },
    default: 'Medium',
  },
  selectedRestaurant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    default: null,
  },
  selectedCombo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Combo',
    default: null,
  },
  estimatedTotal: {
    type: Number,
    min: [0, 'Estimated total cannot be negative'],
    default: 0,
    validate: {
      validator: Number.isFinite,
      message: 'Estimated total must be a valid number',
    },
  },
  platterCustomization: {
    type: new mongoose.Schema(
      {
        restaurantId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Restaurant',
          default: null,
        },
        restaurantName: {
          type: String,
          default: '',
        },
        mealType: {
          type: String,
          enum: ['Breakfast', 'Lunch', 'Dinner', ''],
          default: '',
        },
        selectedCompleteCombo: {
          type: mongoose.Schema.Types.Mixed,
          default: null,
        },
        selectedVegCombo: {
          type: mongoose.Schema.Types.Mixed,
          default: null,
        },
        selectedNonVegCombo: {
          type: mongoose.Schema.Types.Mixed,
          default: null,
        },
        memberPlatters: {
          type: [memberPlatterSchema],
          default: [],
        },
        sharedExtras: {
          type: [platterItemSchema],
          default: [],
        },
        pricing: {
          originalComboTotal: { type: Number, default: 0 },
          vegTotal: { type: Number, default: 0 },
          nonVegTotal: { type: Number, default: 0 },
          extraTotal: { type: Number, default: 0 },
          finalTotal: { type: Number, default: 0 },
          priceDifference: { type: Number, default: 0 },
          perPersonCost: { type: Number, default: 0 },
          groupBudget: { type: Number, default: 0 },
          withinBudget: { type: Boolean, default: true },
          overBudgetBy: { type: Number, default: 0 },
          remainingBudget: { type: Number, default: 0 },
        },
        updatedAt: {
          type: Date,
          default: Date.now,
        },
      },
      { _id: false }
    ),
    default: null,
  },
  status: {
    type: String,
    enum: {
      values: ['Draft', 'Preferences Ready', 'Combo Selected', 'Finalized', 'CONFIRMED'],
      message: 'Invalid group status',
    },
    default: 'Draft',
  },
  orderStatus: {
    type: String,
    enum: {
      values: ['EDITABLE', 'CONFIRMED'],
      message: 'Invalid order status',
    },
    default: 'EDITABLE',
  },
  editStatus: {
    type: String,
    enum: {
      values: ['OPEN', 'LOCKED'],
      message: 'Invalid edit status',
    },
    default: 'OPEN',
  },
  confirmedOrder: {
    type: new mongoose.Schema(
      {
        orderId: {
          type: String,
          trim: true,
        },
        confirmedAt: {
          type: Date,
        },
        groupName: { type: String, default: '' },
        groupCode: { type: String, default: '' },
        restaurantId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Restaurant',
          default: null,
        },
        restaurantName: { type: String, default: '' },
        completeComboId: { type: String, default: '' },
        completeComboName: { type: String, default: '' },
        mealType: { type: String, default: 'Lunch' },
        budgetLevel: { type: String, default: 'Medium' },
        totalMembers: { type: Number, default: 0 },
        vegCount: { type: Number, default: 0 },
        nonVegCount: { type: Number, default: 0 },
        vegSubtotal: { type: Number, default: 0 },
        nonVegSubtotal: { type: Number, default: 0 },
        additionalSubtotal: { type: Number, default: 0 },
        finalTotal: { type: Number, default: 0 },
        pricePerPerson: { type: Number, default: 0 },
        groupBudget: { type: Number, default: 0 },
        withinBudget: { type: Boolean, default: true },
        overBudgetBy: { type: Number, default: 0 },
        items: {
          type: [platterItemSchema],
          default: [],
        },
        memberPlatters: {
          type: [memberPlatterSchema],
          default: [],
        },
        sharedExtras: {
          type: [platterItemSchema],
          default: [],
        },
        confirmationMessage: {
          type: String,
          default: 'Your group order has been successfully confirmed in ComboCrew.',
        },
        demoModeNotice: {
          type: String,
          default: 'Confirmed inside ComboCrew only. No live restaurant, Swiggy, or payment submission was performed.',
        },
      },
      { _id: false }
    ),
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

groupSchema.index(
  { 'confirmedOrder.orderId': 1 },
  { unique: true, sparse: true }
);

/**
 * Helper method to check if a group's order is permanently locked after confirmation.
 */
groupSchema.methods.isOrderLocked = function () {
  return (
    this.orderStatus === 'CONFIRMED' ||
    this.editStatus === 'LOCKED' ||
    this.status === 'CONFIRMED'
  );
};

/**
 * Schema-level integrity rules before validation:
 * - A group cannot choose a combo without also selecting a restaurant.
 * - Embedded members list cannot exceed totalMembers.
 */
groupSchema.pre('validate', function () {
  if (this.selectedCombo && !this.selectedRestaurant) {
    this.invalidate(
      'selectedRestaurant',
      'A restaurant must be selected before assigning a combo to the group.'
    );
  }

  if (
    Array.isArray(this.members) &&
    typeof this.totalMembers === 'number' &&
    this.members.length > this.totalMembers
  ) {
    this.invalidate(
      'members',
      `Number of embedded members (${this.members.length}) cannot exceed totalMembers (${this.totalMembers}).`
    );
  }
});

/**
 * Helper method to verify that selectedCombo belongs to selectedRestaurant.
 * Prevents a group from accidentally selecting a combo from a different restaurant.
 */
groupSchema.methods.verifySingleRestaurantCombo = async function () {
  if (!this.selectedCombo) return true;

  if (!this.selectedRestaurant) {
    throw new Error('Cannot assign a combo without selecting a restaurant first.');
  }

  const Combo = mongoose.model('Combo');
  const Restaurant = mongoose.model('Restaurant');

  const [restaurantDoc, comboDoc] = await Promise.all([
    Restaurant.findById(this.selectedRestaurant),
    Combo.findById(this.selectedCombo),
  ]);

  if (!restaurantDoc) {
    throw new Error('Selected restaurant was not found.');
  }

  if (!restaurantDoc.isActive) {
    throw new Error(`Restaurant "${restaurantDoc.restaurantName}" is inactive.`);
  }

  if (!comboDoc) {
    throw new Error('Selected combo was not found.');
  }

  if (comboDoc.restaurant.toString() !== this.selectedRestaurant.toString()) {
    throw new Error(
      'Invalid combo selection: selected combo belongs to a different restaurant. One group order must belong to one restaurant.'
    );
  }

  return true;
};

/**
 * Enforce single-restaurant consistency automatically before saving a Group document
 * whenever selectedCombo is present.
 */
groupSchema.pre('save', async function () {
  if (this.selectedCombo) {
    await this.verifySingleRestaurantCombo();
  }
});

module.exports = mongoose.model('Group', groupSchema);
