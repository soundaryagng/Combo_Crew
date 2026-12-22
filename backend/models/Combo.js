const mongoose = require('mongoose');

/**
 * Combo Item Subdocument Schema
 * Stores the selected dish details and optional menuItemId reference from the Restaurant's menu.
 */
const comboItemSchema = new mongoose.Schema(
  {
    menuItemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: false,
    },
    itemName: {
      type: String,
      required: [true, 'Combo item name is required'],
      trim: true,
      minlength: [2, 'Combo item name must be at least 2 characters'],
    },
    quantity: {
      type: Number,
      required: [true, 'Combo item quantity is required'],
      min: [1, 'Quantity must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'Quantity must be a whole number',
      },
    },
    unitPrice: {
      type: Number,
      required: [true, 'Unit price is required'],
      min: [0, 'Unit price cannot be negative'],
      validate: {
        validator: Number.isFinite,
        message: 'Unit price must be a valid number',
      },
    },
    dietaryType: {
      type: String,
      required: [true, 'Dietary type is required for each combo item'],
      enum: {
        values: ['Veg', 'Non-Veg', 'Vegan'],
        message: 'Item dietary type must be Veg, Non-Veg, or Vegan',
      },
    },
  },
  { _id: true }
);

/**
 * Combo Schema
 * Each combo belongs to exactly one Restaurant and groups multiple combo items.
 */
const comboSchema = new mongoose.Schema({
  comboName: {
    type: String,
    required: [true, 'Combo name is required'],
    trim: true,
    minlength: [2, 'Combo name must be at least 2 characters'],
  },
  description: {
    type: String,
    trim: true,
    default: '',
  },
  restaurant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    required: [true, 'Combo must belong to a single restaurant'],
  },
  groupSize: {
    type: Number,
    required: [true, 'Group size is required'],
    min: [2, 'Group size must be at least 2'],
    max: [12, 'Group size cannot exceed 12'],
    validate: {
      validator: Number.isInteger,
      message: 'Group size must be a whole number',
    },
  },
  comboType: {
    type: String,
    required: [true, 'Combo type is required'],
    enum: {
      values: ['Fixed', 'AI Generated'],
      message: 'Combo type must be Fixed or AI Generated',
    },
    default: 'Fixed',
  },
  dietaryCategory: {
    type: String,
    required: [true, 'Dietary category is required'],
    enum: {
      values: ['Veg', 'Non-Veg', 'Mixed'],
      message: 'Dietary category must be Veg, Non-Veg, or Mixed',
    },
  },
  items: {
    type: [comboItemSchema],
    validate: {
      validator: (arr) => Array.isArray(arr) && arr.length > 0,
      message: 'A combo must include at least one item',
    },
  },
  totalPrice: {
    type: Number,
    required: [true, 'Total price is required'],
    min: [0, 'Total price cannot be negative'],
    validate: {
      validator: Number.isFinite,
      message: 'Total price must be a valid number',
    },
  },
  pricePerPerson: {
    type: Number,
    required: [true, 'Price per person is required'],
    min: [0, 'Price per person cannot be negative'],
    validate: {
      validator: Number.isFinite,
      message: 'Price per person must be a valid number',
    },
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

/**
 * Automatically calculate totalPrice and pricePerPerson from combo items
 * when omitted before validation, keeping totals consistent.
 */
comboSchema.pre('validate', function () {
  if (Array.isArray(this.items) && this.items.length > 0) {
    const hasInvalidItemNumbers = this.items.some(
      (item) =>
        typeof item.quantity !== 'number' ||
        item.quantity < 1 ||
        typeof item.unitPrice !== 'number' ||
        item.unitPrice < 0
    );

    if (!hasInvalidItemNumbers) {
      const computedTotal = this.items.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0
      );

      if (this.totalPrice === undefined || this.totalPrice === null) {
        this.totalPrice = computedTotal;
      }

      if (
        (this.pricePerPerson === undefined || this.pricePerPerson === null) &&
        this.groupSize > 0
      ) {
        this.pricePerPerson = Math.round(this.totalPrice / this.groupSize);
      }
    }
  }
});

/**
 * Verify that all menuItemId references in this combo exist on the linked
 * Restaurant and are currently marked available (never treat unavailable items as available).
 */
comboSchema.methods.verifyMenuAvailability = async function () {
  const Restaurant = mongoose.model('Restaurant');
  const restaurantDoc = await Restaurant.findById(this.restaurant);

  if (!restaurantDoc) {
    throw new Error('Referenced restaurant does not exist.');
  }

  if (!restaurantDoc.isActive) {
    throw new Error(`Restaurant "${restaurantDoc.restaurantName}" is currently inactive.`);
  }

  for (const comboItem of this.items) {
    if (comboItem.menuItemId) {
      const menuItem = restaurantDoc.menu.id(comboItem.menuItemId);
      if (!menuItem) {
        throw new Error(
          `Combo item "${comboItem.itemName}" does not belong to "${restaurantDoc.restaurantName}".`
        );
      }
      if (menuItem.available !== true) {
        throw new Error(
          `Combo item "${menuItem.itemName}" is currently unavailable and cannot be ordered.`
        );
      }
    }
  }

  return true;
};

module.exports = mongoose.model('Combo', comboSchema);
