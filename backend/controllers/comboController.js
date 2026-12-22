const Combo = require('../models/Combo');
const Restaurant = require('../models/Restaurant');
const Group = require('../models/Group');
const { sendSuccess, sendError } = require('../middleware/errorMiddleware');
const {
  isValidObjectId,
  calculateComboPricing,
  validateComboWithinBudget,
} = require('../middleware/validation');

/**
 * Validate and resolve combo items against a single Restaurant's menu.
 * Rejects:
 * - Items explicitly tagged with a different restaurantId
 * - menuItemId references not belonging to this restaurant (including items from other restaurants)
 * - Menu items marked unavailable (available === false)
 */
async function resolveAndValidateComboItems(restaurantDoc, rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { valid: false, status: 400, message: 'Combo must contain at least one item.' };
  }

  const resolvedItems = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const raw = rawItems[i];

    if (
      raw.restaurantId &&
      String(raw.restaurantId) !== restaurantDoc._id.toString()
    ) {
      return {
        valid: false,
        status: 400,
        message: `Item "${raw.itemName || i + 1}" belongs to a different restaurant. A combo cannot contain items from multiple restaurants.`,
      };
    }

    if (raw.menuItemId) {
      if (!isValidObjectId(raw.menuItemId)) {
        return {
          valid: false,
          status: 400,
          message: `Invalid menuItemId on item "${raw.itemName || i + 1}".`,
        };
      }

      const menuItem = restaurantDoc.menu.id(raw.menuItemId);
      if (!menuItem) {
        const otherOwner = await Restaurant.exists({
          _id: { $ne: restaurantDoc._id },
          'menu._id': raw.menuItemId,
        });
        return {
          valid: false,
          status: otherOwner ? 400 : 404,
          message: otherOwner
            ? `Menu item "${raw.itemName || raw.menuItemId}" belongs to a different restaurant and cannot be added to this combo.`
            : `Menu item "${raw.menuItemId}" was not found in "${restaurantDoc.restaurantName}".`,
        };
      }

      if (menuItem.available !== true) {
        return {
          valid: false,
          status: 400,
          message: `Menu item "${menuItem.itemName}" is currently unavailable and cannot be added to a combo.`,
        };
      }

      resolvedItems.push({
        menuItemId: menuItem._id,
        itemName: raw.itemName || menuItem.itemName,
        quantity: raw.quantity,
        unitPrice: raw.unitPrice !== undefined ? raw.unitPrice : menuItem.price,
        dietaryType: raw.dietaryType || menuItem.dietaryType,
      });
    } else {
      // If provided only by name, verify it isn't marked unavailable in this restaurant
      if (raw.itemName) {
        const matched = restaurantDoc.menu.find(
          (m) => m.itemName.toLowerCase() === String(raw.itemName).trim().toLowerCase()
        );
        if (matched && matched.available !== true) {
          return {
            valid: false,
            status: 400,
            message: `Menu item "${matched.itemName}" is currently unavailable and cannot be added to a combo.`,
          };
        }
      }

      resolvedItems.push({
        itemName: raw.itemName,
        quantity: raw.quantity,
        unitPrice: raw.unitPrice,
        dietaryType: raw.dietaryType,
      });
    }
  }

  return { valid: true, items: resolvedItems };
}

/**
 * POST /api/combos
 * Create a combo for a single restaurant and calculate totalPrice + pricePerPerson.
 */
exports.createCombo = async (req, res, next) => {
  try {
    const {
      comboName,
      description,
      restaurant: restaurantId,
      groupSize,
      comboType = 'Fixed',
      dietaryCategory,
      items,
      groupId,
      groupBudget,
    } = req.body;

    if (!comboName || !restaurantId || groupSize === undefined || !dietaryCategory) {
      return sendError(
        res,
        400,
        'comboName, restaurant, groupSize, and dietaryCategory are required.'
      );
    }

    if (!isValidObjectId(restaurantId)) {
      return sendError(res, 400, 'Invalid restaurant ID format.');
    }

    const restaurantDoc = await Restaurant.findById(restaurantId);
    if (!restaurantDoc) {
      return sendError(res, 404, 'Restaurant not found');
    }
    if (!restaurantDoc.isActive) {
      return sendError(res, 400, 'Cannot create a combo for an inactive restaurant.');
    }

    const itemResolution = await resolveAndValidateComboItems(restaurantDoc, items);
    if (!itemResolution.valid) {
      return sendError(res, itemResolution.status, itemResolution.message);
    }

    const pricing = calculateComboPricing(itemResolution.items, Number(groupSize));
    if (!pricing.valid) {
      return sendError(res, 400, pricing.error);
    }

    // Optional budget validation if groupId or groupBudget was provided
    let targetBudget = groupBudget !== undefined ? Number(groupBudget) : null;
    if (groupId) {
      if (!isValidObjectId(groupId)) {
        return sendError(res, 400, 'Invalid groupId format.');
      }
      const groupDoc = await Group.findById(groupId);
      if (!groupDoc) {
        return sendError(res, 404, 'Group not found for budget verification.');
      }
      targetBudget = groupDoc.totalBudget;
    }

    if (targetBudget !== null) {
      const budgetCheck = validateComboWithinBudget(pricing.totalPrice, targetBudget);
      if (!budgetCheck.withinBudget) {
        return sendError(res, 400, budgetCheck.warning, {
          budgetWarning: budgetCheck.warning,
          totalPrice: pricing.totalPrice,
          groupBudget: targetBudget,
        });
      }
    }

    const combo = await Combo.create({
      comboName,
      description,
      restaurant: restaurantId,
      groupSize: Number(groupSize),
      comboType,
      dietaryCategory,
      items: itemResolution.items,
      totalPrice: pricing.totalPrice,
      pricePerPerson: pricing.pricePerPerson,
    });

    return sendSuccess(res, 201, 'Combo created successfully', combo);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/combos
 * Retrieve all combos belonging to active restaurants whose referenced items are available.
 */
exports.getAllCombos = async (req, res, next) => {
  try {
    const combos = await Combo.find()
      .populate('restaurant', 'restaurantName location cuisineTypes isActive menu')
      .sort({ createdAt: -1 });

    // Exclude combos from inactive restaurants or with unavailable referenced menu items
    const availableCombos = combos
      .filter((combo) => {
        const rest = combo.restaurant;
        if (!rest || !rest.isActive) return false;

        return combo.items.every((item) => {
          if (!item.menuItemId) return true;
          const menuEntry = rest.menu.id(item.menuItemId);
          return menuEntry && menuEntry.available === true;
        });
      })
      .map((combo) => {
        const obj = combo.toObject();
        if (obj.restaurant && obj.restaurant.menu) {
          delete obj.restaurant.menu;
        }
        return obj;
      });

    return sendSuccess(
      res,
      200,
      'Available combos retrieved successfully',
      availableCombos,
      { count: availableCombos.length }
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/combos/:id
 * Retrieve one combo by its MongoDB ID.
 */
exports.getComboById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid combo ID format.');
    }

    const combo = await Combo.findById(id).populate(
      'restaurant',
      'restaurantName location cuisineTypes isActive'
    );

    if (!combo) {
      return sendError(res, 404, 'Combo not found');
    }

    return sendSuccess(res, 200, 'Combo retrieved successfully', combo);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/restaurants/:id/combos
 * Retrieve all combos belonging to a specific restaurant.
 */
exports.getCombosByRestaurant = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid restaurant ID format.');
    }

    const restaurant = await Restaurant.findById(id);
    if (!restaurant) {
      return sendError(res, 404, 'Restaurant not found');
    }

    const combos = await Combo.find({ restaurant: id }).sort({ createdAt: -1 });

    return sendSuccess(
      res,
      200,
      'Restaurant combos retrieved successfully',
      combos,
      {
        restaurantId: restaurant._id,
        restaurantName: restaurant.restaurantName,
        count: combos.length,
      }
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/combos/:id
 * Update combo details and recalculate totalPrice and pricePerPerson.
 */
exports.updateCombo = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid combo ID format.');
    }

    const combo = await Combo.findById(id);
    if (!combo) {
      return sendError(res, 404, 'Combo not found');
    }

    const {
      comboName,
      description,
      groupSize,
      comboType,
      dietaryCategory,
      items,
      groupId,
      groupBudget,
    } = req.body;

    const restaurantDoc = await Restaurant.findById(combo.restaurant);
    if (!restaurantDoc) {
      return sendError(res, 404, 'Associated restaurant not found.');
    }

    let nextItems = combo.items.map((item) => item.toObject());
    if (items !== undefined) {
      const itemResolution = await resolveAndValidateComboItems(restaurantDoc, items);
      if (!itemResolution.valid) {
        return sendError(res, itemResolution.status, itemResolution.message);
      }
      nextItems = itemResolution.items;
    }

    const nextGroupSize =
      groupSize !== undefined ? Number(groupSize) : combo.groupSize;

    const pricing = calculateComboPricing(nextItems, nextGroupSize);
    if (!pricing.valid) {
      return sendError(res, 400, pricing.error);
    }

    // Optional budget check when updating combo for a group
    let targetBudget = groupBudget !== undefined ? Number(groupBudget) : null;
    if (groupId) {
      if (!isValidObjectId(groupId)) {
        return sendError(res, 400, 'Invalid groupId format.');
      }
      const groupDoc = await Group.findById(groupId);
      if (!groupDoc) {
        return sendError(res, 404, 'Group not found for budget verification.');
      }
      targetBudget = groupDoc.totalBudget;
    }

    if (targetBudget !== null) {
      const budgetCheck = validateComboWithinBudget(pricing.totalPrice, targetBudget);
      if (!budgetCheck.withinBudget) {
        return sendError(res, 400, budgetCheck.warning, {
          budgetWarning: budgetCheck.warning,
          totalPrice: pricing.totalPrice,
          groupBudget: targetBudget,
        });
      }
    }

    if (comboName !== undefined) combo.comboName = comboName;
    if (description !== undefined) combo.description = description;
    if (comboType !== undefined) combo.comboType = comboType;
    if (dietaryCategory !== undefined) combo.dietaryCategory = dietaryCategory;
    combo.groupSize = nextGroupSize;
    combo.items = nextItems;
    combo.totalPrice = pricing.totalPrice;
    combo.pricePerPerson = pricing.pricePerPerson;

    const updated = await combo.save();
    return sendSuccess(res, 200, 'Combo updated successfully', updated);
  } catch (error) {
    return next(error);
  }
};
