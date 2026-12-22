const crypto = require('crypto');
const Group = require('../models/Group');
const Restaurant = require('../models/Restaurant');
const Combo = require('../models/Combo');
const { sendSuccess, sendError } = require('../middleware/errorMiddleware');
const {
  isValidObjectId,
  validateBudgets,
  validateComboWithinBudget,
} = require('../middleware/validation');
const { checkStrictDietaryMatch } = require('../utils/dietaryRules');

const ORDER_LOCKED_MESSAGE = 'Order is already confirmed and cannot be modified.';

/**
 * Check whether a group's order is permanently confirmed & locked.
 */
function isGroupOrderLocked(group) {
  if (!group) return false;
  return (
    group.orderStatus === 'CONFIRMED' ||
    group.editStatus === 'LOCKED' ||
    group.status === 'CONFIRMED'
  );
}

/**
 * Generate a unique readable Order ID (e.g., CC-20261222-8F3A2C).
 */
function generateOrderId() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CC-${y}${m}${d}-${rand}`;
}

/**
 * Aggregate confirmed food items across all member platters and shared extras.
 */
function aggregateConfirmedItems(verifiedPlatters = [], verifiedSharedExtras = []) {
  const map = new Map();
  const push = (item) => {
    const key = `${String(item.menuItemId)}::${item.role || 'Extra'}`;
    if (!map.has(key)) {
      map.set(key, {
        ...item,
        quantity: 0,
        subtotal: 0,
      });
    }
    const target = map.get(key);
    target.quantity += Number(item.quantity || 1);
    target.subtotal = Math.round(target.unitPrice * target.quantity * 100) / 100;
  };

  verifiedPlatters.forEach((p) => {
    (p.mainItems || []).forEach(push);
    (p.sideItems || []).forEach(push);
    (p.extraItems || []).forEach(push);
  });
  verifiedSharedExtras.forEach(push);

  return Array.from(map.values());
}

/**
 * Assign safe, available dishes from a restaurant + combo to each group member.
 * Uses Restaurant.isItemSafeForMember so dietary, availability, allergy, and
 * excluded-ingredient constraints are never bypassed.
 */
function buildSafeMemberAssignments(group, restaurantDoc, comboDoc) {
  const availableItems = restaurantDoc.getAvailableMenuItems();
  const comboMenuItems = (comboDoc.items || [])
    .map((ci) => (ci.menuItemId ? restaurantDoc.menu.id(ci.menuItemId) : null))
    .filter((item) => item && item.available === true);

  const pool = [...comboMenuItems, ...availableItems];
  let total = 0;

  group.members.forEach((member) => {
    const safeCandidates = pool.filter(
      (item) => restaurantDoc.isItemSafeForMember(item, member).safe
    );

    const categoryMatch = safeCandidates.find((item) =>
      (member.preferredFoodCategories || []).includes(item.category)
    );
    const chosen = categoryMatch || safeCandidates[0] || null;

    if (chosen) {
      const hasAllergies = (member.allergies || []).length > 0;
      const missingAllergenList = !chosen.allergens || chosen.allergens.length === 0;
      member.assignedDish = {
        menuItemId: chosen._id,
        itemName: chosen.itemName,
        unitPrice: chosen.price,
        dietaryType: chosen.dietaryType,
        allergens: chosen.allergens || [],
        allergenWarning:
          hasAllergies && missingAllergenList
            ? 'Allergen details are not listed for this dish; confirm ingredients before ordering.'
            : '',
      };
      total += chosen.price;
    } else {
      member.assignedDish = {
        menuItemId: null,
        itemName: '',
        unitPrice: 0,
        dietaryType: '',
        allergens: [],
        allergenWarning: '',
      };
    }
  });

  return Math.round(total * 100) / 100;
}

/**
 * Generate a unique 6-character uppercase group code (e.g., CREW9K).
 */
async function generateUniqueGroupCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 10; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[crypto.randomInt(0, chars.length)];
    }
    const candidate = `CR${suffix}`;
    const exists = await Group.exists({ groupCode: candidate });
    if (!exists) return candidate;
  }
  return `CR${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

/**
 * POST /api/groups
 * Create a new food ordering group with members and total budget.
 */
exports.createGroup = async (req, res, next) => {
  try {
    const {
      groupName,
      groupCode,
      createdBy,
      members = [],
      totalMembers,
      totalBudget,
      mealType = 'Lunch',
      budgetLevel = 'Medium',
      selectedRestaurant = null,
      selectedCombo = null,
      status = 'Draft',
    } = req.body;

    if (!groupName || !createdBy) {
      return sendError(res, 400, 'groupName and createdBy are required.');
    }

    if (!Array.isArray(members)) {
      return sendError(res, 400, 'members must be an array.');
    }

    const budgetCheck = validateBudgets({ totalBudget, members });
    if (!budgetCheck.valid) {
      return sendError(res, 400, budgetCheck.errors[0], {
        errors: budgetCheck.errors,
      });
    }

    const resolvedTotalMembers =
      totalMembers !== undefined ? Number(totalMembers) : members.length;

    if (
      !Number.isInteger(resolvedTotalMembers) ||
      resolvedTotalMembers < 2 ||
      resolvedTotalMembers > 12
    ) {
      return sendError(
        res,
        400,
        'totalMembers must be a whole number between 2 and 12.'
      );
    }

    let estimatedTotal = 0;

    if (selectedRestaurant) {
      if (!isValidObjectId(selectedRestaurant)) {
        return sendError(res, 400, 'Invalid selectedRestaurant ID.');
      }
      const restaurant = await Restaurant.findById(selectedRestaurant);
      if (!restaurant || !restaurant.isActive) {
        return sendError(res, 404, 'Selected restaurant not found or inactive.');
      }
    }

    if (selectedCombo) {
      if (!selectedRestaurant) {
        return sendError(
          res,
          400,
          'selectedRestaurant is required when selecting a combo.'
        );
      }
      if (!isValidObjectId(selectedCombo)) {
        return sendError(res, 400, 'Invalid selectedCombo ID.');
      }
      const combo = await Combo.findById(selectedCombo);
      if (!combo) {
        return sendError(res, 404, 'Selected combo not found.');
      }
      if (combo.restaurant.toString() !== selectedRestaurant.toString()) {
        return sendError(
          res,
          400,
          'Selected combo belongs to a different restaurant. One group order must belong to one restaurant.'
        );
      }

      const comboBudgetCheck = validateComboWithinBudget(
        combo.totalPrice,
        totalBudget
      );
      if (!comboBudgetCheck.withinBudget) {
        return sendError(res, 400, comboBudgetCheck.warning, {
          budgetWarning: comboBudgetCheck.warning,
          comboTotal: combo.totalPrice,
          groupBudget: totalBudget,
        });
      }
      estimatedTotal = combo.totalPrice;
    }

    const finalGroupCode = groupCode
      ? String(groupCode).trim().toUpperCase()
      : await generateUniqueGroupCode();

    const group = await Group.create({
      groupName,
      groupCode: finalGroupCode,
      createdBy,
      members,
      totalMembers: resolvedTotalMembers,
      totalBudget,
      mealType,
      budgetLevel,
      selectedRestaurant,
      selectedCombo,
      estimatedTotal,
      status,
    });

    return sendSuccess(res, 201, 'Group created successfully', group);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/groups
 * Retrieve all groups.
 */
exports.getAllGroups = async (req, res, next) => {
  try {
    const groups = await Group.find()
      .populate('selectedRestaurant', 'restaurantName location cuisineTypes')
      .populate('selectedCombo', 'comboName totalPrice pricePerPerson groupSize')
      .sort({ createdAt: -1 });

    return sendSuccess(res, 200, 'Groups retrieved successfully', groups, {
      count: groups.length,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/groups/:id
 * Retrieve a particular group by its MongoDB ID.
 */
exports.getGroupById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid group ID format.');
    }

    const group = await Group.findById(id)
      .populate('selectedRestaurant', 'restaurantName location cuisineTypes isActive')
      .populate('selectedCombo');

    if (!group) {
      return sendError(res, 404, 'Group not found');
    }

    return sendSuccess(res, 200, 'Group retrieved successfully', group);
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/groups/:id
 * Update group info, members, selected restaurant/combo, and budget.
 */
exports.updateGroup = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid group ID format.');
    }

    const group = await Group.findById(id);
    if (!group) {
      return sendError(res, 404, 'Group not found');
    }

    if (isGroupOrderLocked(group)) {
      return sendError(res, 409, ORDER_LOCKED_MESSAGE, {
        orderLocked: true,
        orderStatus: 'CONFIRMED',
        editStatus: 'LOCKED',
      });
    }

    const {
      groupName,
      members,
      totalMembers,
      totalBudget,
      mealType,
      budgetLevel,
      selectedRestaurant,
      selectedCombo,
      estimatedTotal,
      status,
    } = req.body;

    const effectiveBudget =
      totalBudget !== undefined ? totalBudget : group.totalBudget;
    const effectiveMembers = members !== undefined ? members : group.members;

    const budgetCheck = validateBudgets({
      totalBudget: effectiveBudget,
      members: effectiveMembers,
    });
    if (!budgetCheck.valid) {
      return sendError(res, 400, budgetCheck.errors[0], {
        errors: budgetCheck.errors,
      });
    }

    if (groupName !== undefined) group.groupName = groupName;
    if (totalBudget !== undefined) group.totalBudget = totalBudget;
    if (mealType !== undefined) group.mealType = mealType;
    if (budgetLevel !== undefined) group.budgetLevel = budgetLevel;
    if (status !== undefined) group.status = status;

    if (members !== undefined) {
      if (!Array.isArray(members)) {
        return sendError(res, 400, 'members must be an array.');
      }
      group.members = members;
      group.totalMembers =
        totalMembers !== undefined
          ? Math.max(Number(totalMembers), members.length)
          : members.length;
    } else if (totalMembers !== undefined) {
      group.totalMembers = Number(totalMembers);
    }

    // Handle restaurant/combo updates with single-restaurant and budget safety
    const nextRestaurant =
      selectedRestaurant !== undefined
        ? selectedRestaurant
        : group.selectedRestaurant;
    const nextCombo =
      selectedCombo !== undefined ? selectedCombo : group.selectedCombo;

    if (selectedRestaurant !== undefined && selectedRestaurant !== null) {
      if (!isValidObjectId(selectedRestaurant)) {
        return sendError(res, 400, 'Invalid selectedRestaurant ID.');
      }
      const restaurantDoc = await Restaurant.findById(selectedRestaurant);
      if (!restaurantDoc || !restaurantDoc.isActive) {
        return sendError(res, 404, 'Selected restaurant not found or inactive.');
      }
      // Clear previous combo if switching restaurants and no new combo was specified
      if (
        group.selectedRestaurant &&
        group.selectedRestaurant.toString() !== selectedRestaurant.toString() &&
        selectedCombo === undefined
      ) {
        group.selectedCombo = null;
        group.estimatedTotal = 0;
      }
      group.selectedRestaurant = selectedRestaurant;
    } else if (selectedRestaurant === null) {
      group.selectedRestaurant = null;
      group.selectedCombo = null;
      group.estimatedTotal = 0;
    }

    if (selectedCombo !== undefined) {
      if (selectedCombo === null) {
        group.selectedCombo = null;
        group.estimatedTotal = 0;
      } else {
        if (!nextRestaurant) {
          return sendError(
            res,
            400,
            'A restaurant must be selected before choosing a combo.'
          );
        }
        if (!isValidObjectId(selectedCombo)) {
          return sendError(res, 400, 'Invalid selectedCombo ID.');
        }

        const comboDoc = await Combo.findById(selectedCombo);
        if (!comboDoc) {
          return sendError(res, 404, 'Selected combo not found.');
        }

        if (comboDoc.restaurant.toString() !== nextRestaurant.toString()) {
          return sendError(
            res,
            400,
            'Selected combo belongs to a different restaurant. One group order must belong to one restaurant.'
          );
        }

        const comboBudgetCheck = validateComboWithinBudget(
          comboDoc.totalPrice,
          effectiveBudget
        );
        if (!comboBudgetCheck.withinBudget) {
          return sendError(res, 400, comboBudgetCheck.warning, {
            budgetWarning: comboBudgetCheck.warning,
            comboTotal: comboDoc.totalPrice,
            groupBudget: effectiveBudget,
          });
        }

        group.selectedCombo = selectedCombo;
        group.status = 'Combo Selected';

        // Populate member dish assignments safely from the restaurant + combo
        const restaurantForCombo = await Restaurant.findById(nextRestaurant);
        if (restaurantForCombo) {
          const computedTotal = buildSafeMemberAssignments(
            group,
            restaurantForCombo,
            comboDoc
          );
          const effectiveTotal =
            computedTotal > 0 ? computedTotal : comboDoc.totalPrice;
          const assignedBudgetCheck = validateComboWithinBudget(
            effectiveTotal,
            effectiveBudget
          );
          if (!assignedBudgetCheck.withinBudget) {
            return sendError(res, 400, assignedBudgetCheck.warning, {
              budgetWarning: assignedBudgetCheck.warning,
              comboTotal: effectiveTotal,
              groupBudget: effectiveBudget,
            });
          }
          group.estimatedTotal = effectiveTotal;
        } else {
          group.estimatedTotal = comboDoc.totalPrice;
        }
      }
    } else if (nextCombo && totalBudget !== undefined) {
      // Re-validate existing combo against the updated group budget
      const existingCombo = await Combo.findById(nextCombo);
      if (existingCombo) {
        const recheck = validateComboWithinBudget(
          existingCombo.totalPrice,
          effectiveBudget
        );
        if (!recheck.withinBudget) {
          return sendError(res, 400, recheck.warning, {
            budgetWarning: recheck.warning,
            comboTotal: existingCombo.totalPrice,
            groupBudget: effectiveBudget,
          });
        }
      }
    }

    if (estimatedTotal !== undefined && selectedCombo === undefined) {
      if (typeof estimatedTotal !== 'number' || estimatedTotal < 0) {
        return sendError(res, 400, 'estimatedTotal must be a non-negative number.');
      }
      group.estimatedTotal = estimatedTotal;
    }

    const updated = await group.save();
    return sendSuccess(res, 200, 'Group updated successfully', updated);
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/groups/:id/members
 * Add a new member to an existing group and update totalMembers.
 */
exports.addGroupMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid group ID format.');
    }

    const group = await Group.findById(id);
    if (!group) {
      return sendError(res, 404, 'Group not found');
    }

    if (isGroupOrderLocked(group)) {
      return sendError(res, 409, ORDER_LOCKED_MESSAGE, {
        orderLocked: true,
        orderStatus: 'CONFIRMED',
        editStatus: 'LOCKED',
      });
    }

    if (group.members.length >= 12) {
      return sendError(res, 400, 'Group already has the maximum of 12 members.');
    }

    const newMember = req.body;
    if (!newMember || !newMember.name || !String(newMember.name).trim()) {
      return sendError(res, 400, 'Member name is required.');
    }

    const budgetCheck = validateBudgets({
      totalBudget: group.totalBudget,
      members: [newMember],
    });
    if (!budgetCheck.valid) {
      return sendError(res, 400, budgetCheck.errors[0], {
        errors: budgetCheck.errors,
      });
    }

    group.members.push(newMember);
    group.totalMembers = Math.max(group.members.length, 2);

    const updated = await group.save();
    return sendSuccess(res, 201, 'Member added to group successfully', updated);
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/groups/:id/members/:memberId
 * Remove a member from a group and update totalMembers.
 */
exports.removeGroupMember = async (req, res, next) => {
  try {
    const { id, memberId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(memberId)) {
      return sendError(res, 400, 'Invalid group ID or member ID format.');
    }

    const group = await Group.findById(id);
    if (!group) {
      return sendError(res, 404, 'Group not found');
    }

    if (isGroupOrderLocked(group)) {
      return sendError(res, 409, ORDER_LOCKED_MESSAGE, {
        orderLocked: true,
        orderStatus: 'CONFIRMED',
        editStatus: 'LOCKED',
      });
    }

    const memberDoc = group.members.id(memberId);
    if (!memberDoc) {
      return sendError(res, 404, 'Group member not found');
    }

    if (group.members.length <= 2) {
      return sendError(
        res,
        400,
        'Cannot remove member: a group must have at least 2 members.'
      );
    }

    memberDoc.deleteOne();
    group.totalMembers = group.members.length;

    const updated = await group.save();
    return sendSuccess(res, 200, 'Member removed from group successfully', updated);
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/groups/:id/replace-dish
 * Replace an individual member's assigned dish with an item from the same restaurant.
 * Revalidates price, availability, dietary match, allergies, excluded ingredients,
 * and group budget on the backend before saving.
 */
exports.replaceMemberDish = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { memberId, menuItemId } = req.body;

    if (!isValidObjectId(id) || !isValidObjectId(memberId) || !isValidObjectId(menuItemId)) {
      return sendError(res, 400, 'Valid group ID, memberId, and menuItemId are required.');
    }

    const group = await Group.findById(id);
    if (!group) {
      return sendError(res, 404, 'Group not found');
    }

    if (isGroupOrderLocked(group)) {
      return sendError(res, 409, ORDER_LOCKED_MESSAGE, {
        orderLocked: true,
        orderStatus: 'CONFIRMED',
        editStatus: 'LOCKED',
      });
    }

    if (!group.selectedRestaurant) {
      return sendError(
        res,
        400,
        'No restaurant is selected for this group yet.'
      );
    }

    const member = group.members.id(memberId);
    if (!member) {
      return sendError(res, 404, 'Group member not found');
    }

    const restaurant = await Restaurant.findById(group.selectedRestaurant);
    if (!restaurant || !restaurant.isActive) {
      return sendError(res, 404, 'Selected restaurant not found or inactive.');
    }

    const menuItem = restaurant.menu.id(menuItemId);
    if (!menuItem) {
      return sendError(
        res,
        400,
        `Selected dish does not belong to "${restaurant.restaurantName}". One group order must belong to one restaurant.`
      );
    }

    // Revalidate availability, dietary compatibility, allergies, and excluded ingredients
    const safety = restaurant.isItemSafeForMember(menuItem, member);
    if (!safety.safe) {
      return sendError(res, 400, safety.reasons[0], {
        reasons: safety.reasons,
      });
    }

    // Check for missing or uncertain allergen metadata when the member declared allergies
    const hasMemberAllergies = (member.allergies || []).length > 0;
    const missingAllergenMeta =
      !menuItem.allergens || menuItem.allergens.length === 0;
    const allergenWarning =
      hasMemberAllergies && missingAllergenMeta
        ? `Warning: Allergen details are missing for "${menuItem.itemName}". ComboCrew cannot guarantee it is safe for ${member.name}'s allergies (${member.allergies.join(', ')}).`
        : '';

    // Temporarily update member dish to recompute authoritative backend group total
    member.assignedDish = {
      menuItemId: menuItem._id,
      itemName: menuItem.itemName,
      unitPrice: menuItem.price,
      dietaryType: menuItem.dietaryType,
      allergens: menuItem.allergens || [],
      allergenWarning,
    };

    const recalculatedTotal = group.members.reduce(
      (sum, m) => sum + (m.assignedDish?.unitPrice || 0),
      0
    );
    const roundedTotal = Math.round(recalculatedTotal * 100) / 100;
    const pricePerPerson =
      group.members.length > 0
        ? Math.round((roundedTotal / group.members.length) * 100) / 100
        : 0;

    // Enforce group budget check on the backend
    const budgetCheck = validateComboWithinBudget(roundedTotal, group.totalBudget);
    if (!budgetCheck.withinBudget) {
      return sendError(res, 400, budgetCheck.warning, {
        budgetExceeded: true,
        budgetWarning: budgetCheck.warning,
        estimatedTotal: roundedTotal,
        pricePerPerson,
        groupBudget: group.totalBudget,
      });
    }

    group.estimatedTotal = roundedTotal;
    const updated = await group.save();

    return sendSuccess(
      res,
      200,
      `Dish replaced for ${member.name} successfully`,
      updated,
      {
        pricing: {
          estimatedTotal: roundedTotal,
          pricePerPerson,
          remainingBudget: budgetCheck.remainingBudget,
          withinBudget: true,
        },
        allergenWarning: allergenWarning || null,
      }
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * Normalize & authoritatively price a single platter line item from MongoDB Restaurant.menu.
 * NEVER trusts client-submitted unitPrice, subtotal, itemName, or dietaryType.
 */
function resolveAuthoritativePlatterItem(rawItem, restaurantDoc, memberDoc, allowedRole) {
  if (!rawItem || !rawItem.menuItemId || !isValidObjectId(rawItem.menuItemId)) {
    return { ok: false, message: 'Invalid menuItemId in platter item.' };
  }

  const menuItem = restaurantDoc.menu.id(rawItem.menuItemId);
  if (!menuItem) {
    return {
      ok: false,
      message: `Menu item does not belong to "${restaurantDoc.restaurantName}".`,
    };
  }

  if (menuItem.available !== true) {
    return {
      ok: false,
      message: `"${menuItem.itemName}" is currently unavailable.`,
    };
  }

  const qty = Number(rawItem.quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
    return {
      ok: false,
      message: `Invalid quantity for "${menuItem.itemName}". Quantity must be between 1 and 50.`,
    };
  }

  // Enforce strict two-way Veg / Non-Veg + UNKNOWN rejection + allergy + excluded-ingredient checks
  let allergenWarning = '';
  if (memberDoc) {
    const dietaryCheck = checkStrictDietaryMatch(
      menuItem,
      memberDoc.dietaryPreference,
      memberDoc.name
    );
    if (!dietaryCheck.allowed) {
      return {
        ok: false,
        message: dietaryCheck.reason,
      };
    }

    const safety = restaurantDoc.isItemSafeForMember(menuItem, memberDoc);
    if (!safety.safe) {
      return { ok: false, message: safety.reasons[0] };
    }

    const hasAllergies = (memberDoc.allergies || []).filter(Boolean).length > 0;
    const missingMeta = !menuItem.allergens || menuItem.allergens.length === 0;
    if (hasAllergies && missingMeta) {
      allergenWarning = `Allergen information is missing for "${menuItem.itemName}". Please confirm ingredients with the restaurant before ordering.`;
    }
  }

  const validRoles = ['Main Dish', 'Side Dish', 'Drink', 'Dessert', 'Extra'];
  const role = validRoles.includes(rawItem.role)
    ? rawItem.role
    : allowedRole || 'Extra';

  let originalMenuItemId = null;
  let originalItemName = menuItem.itemName;
  let originalUnitPrice = menuItem.price;
  let isReplaced = false;

  if (rawItem.originalMenuItemId && isValidObjectId(rawItem.originalMenuItemId)) {
    const origDoc = restaurantDoc.menu.id(rawItem.originalMenuItemId);
    if (origDoc) {
      originalMenuItemId = origDoc._id;
      originalItemName = origDoc.itemName;
      originalUnitPrice = origDoc.price;
      isReplaced = String(origDoc._id) !== String(menuItem._id);
    }
  }

  const unitPrice = Number(menuItem.price);
  const subtotal = Math.round(unitPrice * qty * 100) / 100;
  const priceDiff = Math.round((unitPrice - originalUnitPrice) * 100) / 100;

  return {
    ok: true,
    item: {
      menuItemId: menuItem._id,
      itemName: menuItem.itemName,
      dietaryType: menuItem.dietaryType,
      category: menuItem.category || '',
      role,
      unitPrice,
      quantity: qty,
      subtotal,
      originalMenuItemId,
      originalItemName,
      originalUnitPrice,
      priceDiff,
      isReplaced,
      isAdded: Boolean(rawItem.isAdded),
      allergens: Array.isArray(menuItem.allergens) ? menuItem.allergens : [],
      ingredients: Array.isArray(menuItem.ingredients) ? menuItem.ingredients : [],
      allergenWarning,
    },
  };
}

/**
 * PUT /api/groups/:id/platter
 * Save customized per-student platters & shared extras with authoritative server-side
 * price recalculation from MongoDB Restaurant.menu.
 */
exports.savePlatterCustomization = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid group ID format.');
    }

    const group = await Group.findById(id);
    if (!group) {
      return sendError(res, 404, 'Group not found');
    }

    if (isGroupOrderLocked(group)) {
      return sendError(res, 409, ORDER_LOCKED_MESSAGE, {
        orderLocked: true,
        orderStatus: 'CONFIRMED',
        editStatus: 'LOCKED',
      });
    }

    const {
      restaurantId,
      mealType,
      selectedCompleteCombo = null,
      selectedVegCombo = null,
      selectedNonVegCombo = null,
      memberPlatters = [],
      sharedExtras = [],
    } = req.body || {};

    if (!restaurantId || !isValidObjectId(restaurantId)) {
      return sendError(res, 400, 'Valid restaurantId is required.');
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant || !restaurant.isActive) {
      return sendError(res, 404, 'Selected restaurant not found or inactive.');
    }

    const verifiedPlatters = [];
    const allergenWarnings = [];
    let vegTotal = 0;
    let nonVegTotal = 0;
    let extraTotal = 0;
    let derivedOriginalTotal = 0;

    for (const rawPlatter of Array.isArray(memberPlatters) ? memberPlatters : []) {
      const memberDoc =
        group.members.find(
          (m) =>
            String(m._id) === String(rawPlatter.memberId) ||
            (rawPlatter.memberName &&
              m.name.trim().toLowerCase() === String(rawPlatter.memberName).trim().toLowerCase())
        ) || null;

      if (!memberDoc) {
        return sendError(
          res,
          400,
          `Member "${rawPlatter.memberName || rawPlatter.memberId}" does not belong to this group.`
        );
      }

      const mainItems = [];
      for (const item of Array.isArray(rawPlatter.mainItems) ? rawPlatter.mainItems : []) {
        const resolved = resolveAuthoritativePlatterItem(item, restaurant, memberDoc, 'Main Dish');
        if (!resolved.ok) return sendError(res, 400, resolved.message);
        mainItems.push(resolved.item);
        if (resolved.item.allergenWarning) allergenWarnings.push(resolved.item.allergenWarning);
        if (!resolved.item.isAdded) derivedOriginalTotal += resolved.item.originalUnitPrice * resolved.item.quantity;
      }

      const sideItems = [];
      for (const item of Array.isArray(rawPlatter.sideItems) ? rawPlatter.sideItems : []) {
        const resolved = resolveAuthoritativePlatterItem(item, restaurant, memberDoc, 'Side Dish');
        if (!resolved.ok) return sendError(res, 400, resolved.message);
        sideItems.push(resolved.item);
        if (resolved.item.allergenWarning) allergenWarnings.push(resolved.item.allergenWarning);
        if (!resolved.item.isAdded) derivedOriginalTotal += resolved.item.originalUnitPrice * resolved.item.quantity;
      }

      const memberExtras = [];
      for (const item of Array.isArray(rawPlatter.extraItems) ? rawPlatter.extraItems : []) {
        const resolved = resolveAuthoritativePlatterItem(item, restaurant, memberDoc, 'Extra');
        if (!resolved.ok) return sendError(res, 400, resolved.message);
        resolved.item.isAdded = true;
        memberExtras.push(resolved.item);
        if (resolved.item.allergenWarning) allergenWarnings.push(resolved.item.allergenWarning);
      }

      const basePlatterSum =
        mainItems.reduce((s, i) => s + i.subtotal, 0) +
        sideItems.reduce((s, i) => s + i.subtotal, 0);
      const memberExtrasSum = memberExtras.reduce((s, i) => s + i.subtotal, 0);
      const platterTotal = Math.round((basePlatterSum + memberExtrasSum) * 100) / 100;

      if (memberDoc.dietaryPreference === 'Non-Veg') {
        nonVegTotal += platterTotal;
      } else {
        vegTotal += platterTotal;
      }

      // Sync the primary main dish back to member.assignedDish for backwards compatibility
      if (mainItems[0]) {
        memberDoc.assignedDish = {
          menuItemId: mainItems[0].menuItemId,
          itemName: mainItems[0].itemName,
          unitPrice: mainItems[0].unitPrice,
          dietaryType: mainItems[0].dietaryType,
          allergens: mainItems[0].allergens,
          allergenWarning: mainItems[0].allergenWarning,
        };
      }

      verifiedPlatters.push({
        memberId: String(memberDoc._id),
        memberName: memberDoc.name,
        dietaryPreference: memberDoc.dietaryPreference,
        mainItems,
        sideItems,
        extraItems: memberExtras,
        platterTotal,
      });
    }

    // Strict separation: no common/shared side dishes across Veg and Non-Veg categories
    if (Array.isArray(sharedExtras) && sharedExtras.length > 0) {
      return sendError(
        res,
        400,
        'Common/shared side dishes are not allowed. Assign each item directly to a Veg or Non-Veg platter matching its verified dietary category.'
      );
    }
    const verifiedSharedExtras = [];

    vegTotal = Math.round(vegTotal * 100) / 100;
    nonVegTotal = Math.round(nonVegTotal * 100) / 100;
    extraTotal = Math.round(extraTotal * 100) / 100;
    const finalTotal = Math.round((vegTotal + nonVegTotal + extraTotal) * 100) / 100;

    // Authoritatively derive original total from MongoDB Restaurant.menu prices (never trust client-submitted prices)
    let authoritativeVegOrig = 0;
    let authoritativeNonVegOrig = 0;
    for (const platter of verifiedPlatters) {
      const baseOrig = [...platter.mainItems, ...platter.sideItems]
        .filter((i) => !i.isAdded)
        .reduce((s, i) => s + Number(i.originalUnitPrice ?? i.unitPrice) * Number(i.quantity), 0);
      if (platter.dietaryPreference === 'Non-Veg') {
        authoritativeNonVegOrig += baseOrig;
      } else {
        authoritativeVegOrig += baseOrig;
      }
    }
    authoritativeVegOrig = Math.round(authoritativeVegOrig * 100) / 100;
    authoritativeNonVegOrig = Math.round(authoritativeNonVegOrig * 100) / 100;
    const safeOriginal =
      Math.round(derivedOriginalTotal * 100) / 100 ||
      Math.round((authoritativeVegOrig + authoritativeNonVegOrig) * 100) / 100;

    const priceDifference = Math.round((finalTotal - safeOriginal) * 100) / 100;
    const memberCount = group.members.length || 1;
    const perPersonCost = Math.round((finalTotal / memberCount) * 100) / 100;
    const groupBudget = Number(group.totalBudget || 0);
    const withinBudget = groupBudget > 0 ? finalTotal <= groupBudget : true;
    const overBudgetBy = withinBudget ? 0 : Math.round((finalTotal - groupBudget) * 100) / 100;
    const remainingBudget = withinBudget ? Math.max(0, Math.round((groupBudget - finalTotal) * 100) / 100) : 0;

    const vegMemberCount = verifiedPlatters.filter((p) => p.dietaryPreference !== 'Non-Veg').length;
    const nonVegMemberCount = verifiedPlatters.filter((p) => p.dietaryPreference === 'Non-Veg').length;

    const safeMeal = ['Breakfast', 'Lunch', 'Dinner'].includes(mealType)
      ? mealType
      : group.mealType || 'Lunch';

    group.selectedRestaurant = restaurant._id;
    group.mealType = safeMeal;
    group.estimatedTotal = finalTotal;
    if (group.status === 'Draft' || group.status === 'Preferences Ready') {
      group.status = 'Combo Selected';
    }

    group.platterCustomization = {
      restaurantId: restaurant._id,
      restaurantName: restaurant.restaurantName,
      mealType: safeMeal,
      selectedCompleteCombo: selectedCompleteCombo
        ? {
            id: String(selectedCompleteCombo.id || ''),
            categoryTag: String(selectedCompleteCombo.categoryTag || ''),
            comboName: String(selectedCompleteCombo.comboName || ''),
            description: String(selectedCompleteCombo.description || ''),
            reason: String(selectedCompleteCombo.reason || ''),
            totalMembers: verifiedPlatters.length,
            vegCount: vegMemberCount,
            nonVegCount: nonVegMemberCount,
            vegSubtotal: vegTotal,
            nonVegSubtotal: nonVegTotal,
            originalTotal: safeOriginal,
          }
        : null,
      selectedVegCombo: selectedVegCombo
        ? {
            id: selectedVegCombo.id || '',
            categoryTag: selectedVegCombo.categoryTag || '',
            comboName: selectedVegCombo.comboName || '',
            originalTotal: authoritativeVegOrig,
            memberCount: vegMemberCount,
            reason: selectedVegCombo.reason || '',
          }
        : null,
      selectedNonVegCombo: selectedNonVegCombo
        ? {
            id: selectedNonVegCombo.id || '',
            categoryTag: selectedNonVegCombo.categoryTag || '',
            comboName: selectedNonVegCombo.comboName || '',
            originalTotal: authoritativeNonVegOrig,
            memberCount: nonVegMemberCount,
            reason: selectedNonVegCombo.reason || '',
          }
        : null,
      memberPlatters: verifiedPlatters,
      sharedExtras: verifiedSharedExtras,
      pricing: {
        originalComboTotal: safeOriginal,
        vegTotal,
        nonVegTotal,
        extraTotal,
        finalTotal,
        priceDifference,
        perPersonCost,
        groupBudget,
        withinBudget,
        overBudgetBy,
        remainingBudget,
      },
      updatedAt: new Date(),
    };

    const updated = await group.save();

    return sendSuccess(res, 200, 'Platter customization validated and saved.', updated, {
      pricing: group.platterCustomization.pricing,
      allergenWarnings: [...new Set(allergenWarnings)],
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Pure validator & builder for confirming an order from a Group + Restaurant document.
 * Recomputes every price strictly from restaurant.menu — never trusts client prices.
 */
function buildAuthoritativeConfirmedOrder({
  group,
  restaurant,
  memberPlatters = [],
  sharedExtras = [],
  mealType,
  selectedCompleteCombo = null,
}) {
  if (isGroupOrderLocked(group)) {
    return { ok: false, status: 409, message: ORDER_LOCKED_MESSAGE, orderLocked: true };
  }

  if (!restaurant || !restaurant.isActive) {
    return { ok: false, status: 404, message: 'Selected restaurant not found or inactive.' };
  }

  const rawPlatters =
    Array.isArray(memberPlatters) && memberPlatters.length > 0
      ? memberPlatters
      : group.platterCustomization?.memberPlatters || [];

  const rawSharedExtras = Array.isArray(sharedExtras)
    ? sharedExtras
    : group.platterCustomization?.sharedExtras || [];

  if (!Array.isArray(rawPlatters) || rawPlatters.length === 0) {
    return {
      ok: false,
      status: 400,
      message: 'Please select a complete group combo before confirming the order.',
    };
  }

  const verifiedPlatters = [];
  let vegSubtotal = 0;
  let nonVegSubtotal = 0;
  let additionalSubtotal = 0;
  let totalItemCount = 0;

  for (const rawPlatter of rawPlatters) {
    const memberDoc =
      group.members.find(
        (m) =>
          String(m._id) === String(rawPlatter.memberId) ||
          (rawPlatter.memberName &&
            m.name.trim().toLowerCase() === String(rawPlatter.memberName).trim().toLowerCase())
      ) || null;

    if (!memberDoc) {
      return {
        ok: false,
        status: 400,
        message: `Member "${rawPlatter.memberName || rawPlatter.memberId}" does not belong to this group.`,
      };
    }

    const mainItems = [];
    for (const item of Array.isArray(rawPlatter.mainItems) ? rawPlatter.mainItems : []) {
      const resolved = resolveAuthoritativePlatterItem(item, restaurant, memberDoc, 'Main Dish');
      if (!resolved.ok) return { ok: false, status: 400, message: resolved.message };
      mainItems.push(resolved.item);
      totalItemCount += resolved.item.quantity;
    }

    const sideItems = [];
    for (const item of Array.isArray(rawPlatter.sideItems) ? rawPlatter.sideItems : []) {
      const resolved = resolveAuthoritativePlatterItem(item, restaurant, memberDoc, 'Side Dish');
      if (!resolved.ok) return { ok: false, status: 400, message: resolved.message };
      sideItems.push(resolved.item);
      totalItemCount += resolved.item.quantity;
    }

    const memberExtras = [];
    for (const item of Array.isArray(rawPlatter.extraItems) ? rawPlatter.extraItems : []) {
      const resolved = resolveAuthoritativePlatterItem(item, restaurant, memberDoc, 'Extra');
      if (!resolved.ok) return { ok: false, status: 400, message: resolved.message };
      resolved.item.isAdded = true;
      memberExtras.push(resolved.item);
      totalItemCount += resolved.item.quantity;
    }

    const basePlatterSum =
      mainItems.reduce((s, i) => s + i.subtotal, 0) +
      sideItems.reduce((s, i) => s + i.subtotal, 0);
    const memberExtrasSum = memberExtras.reduce((s, i) => s + i.subtotal, 0);
    const platterTotal = Math.round((basePlatterSum + memberExtrasSum) * 100) / 100;

    if (memberDoc.dietaryPreference === 'Non-Veg') {
      nonVegSubtotal += platterTotal;
    } else {
      vegSubtotal += platterTotal;
    }

    verifiedPlatters.push({
      memberId: String(memberDoc._id),
      memberName: memberDoc.name,
      dietaryPreference: memberDoc.dietaryPreference,
      mainItems,
      sideItems,
      extraItems: memberExtras,
      platterTotal,
    });
  }

  // Strict separation: no common/shared side dishes allowed at confirmation either
  if (Array.isArray(rawSharedExtras) && rawSharedExtras.length > 0) {
    return {
      ok: false,
      status: 400,
      message:
        'Common/shared side dishes are not allowed. Assign each item directly to a Veg or Non-Veg platter matching its verified dietary category.',
    };
  }
  const verifiedSharedExtras = [];

  if (totalItemCount === 0) {
    return {
      ok: false,
      status: 400,
      message: 'Order must contain at least one valid food item.',
    };
  }

  vegSubtotal = Math.round(vegSubtotal * 100) / 100;
  nonVegSubtotal = Math.round(nonVegSubtotal * 100) / 100;
  additionalSubtotal = Math.round(additionalSubtotal * 100) / 100;
  const finalTotal = Math.round((vegSubtotal + nonVegSubtotal + additionalSubtotal) * 100) / 100;

  const vegCount = verifiedPlatters.filter((p) => p.dietaryPreference !== 'Non-Veg').length;
  const nonVegCount = verifiedPlatters.filter((p) => p.dietaryPreference === 'Non-Veg').length;
  const totalMembers = verifiedPlatters.length;
  const pricePerPerson = Math.round((finalTotal / Math.max(1, totalMembers)) * 100) / 100;
  const groupBudget = Number(group.totalBudget || 0);
  const withinBudget = groupBudget > 0 ? finalTotal <= groupBudget : true;
  const overBudgetBy = withinBudget ? 0 : Math.round((finalTotal - groupBudget) * 100) / 100;
  const safeMeal = ['Breakfast', 'Lunch', 'Dinner'].includes(mealType)
    ? mealType
    : group.platterCustomization?.mealType || group.mealType || 'Lunch';

  const comboMeta = selectedCompleteCombo || group.platterCustomization?.selectedCompleteCombo || null;
  const confirmedItems = aggregateConfirmedItems(verifiedPlatters, verifiedSharedExtras);
  const orderId = generateOrderId();
  const confirmedAt = new Date();

  const confirmedOrder = {
    orderId,
    confirmedAt,
    groupName: group.groupName,
    groupCode: group.groupCode,
    restaurantId: restaurant._id,
    restaurantName: restaurant.restaurantName,
    completeComboId: String(comboMeta?.id || ''),
    completeComboName: String(comboMeta?.comboName || 'Complete Group Combo'),
    mealType: safeMeal,
    budgetLevel: group.budgetLevel || 'Medium',
    totalMembers,
    vegCount,
    nonVegCount,
    vegSubtotal,
    nonVegSubtotal,
    additionalSubtotal,
    finalTotal,
    pricePerPerson,
    groupBudget,
    withinBudget,
    overBudgetBy,
    items: confirmedItems,
    memberPlatters: verifiedPlatters,
    sharedExtras: verifiedSharedExtras,
    confirmationMessage: 'Your group order has been successfully confirmed in ComboCrew.',
    demoModeNotice:
      'Confirmed inside ComboCrew only. No live restaurant, Swiggy, or payment submission was performed.',
  };

  return { ok: true, confirmedOrder };
}

/**
 * POST /api/groups/:id/confirm-order
 * Atomically validate, confirm, save, and permanently lock a group order in MongoDB.
 */
exports.confirmGroupOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid group ID format.');
    }

    const group = await Group.findById(id);
    if (!group) {
      return sendError(res, 404, 'Group not found');
    }

    if (isGroupOrderLocked(group)) {
      return sendError(res, 409, ORDER_LOCKED_MESSAGE, {
        orderLocked: true,
        orderStatus: 'CONFIRMED',
        editStatus: 'LOCKED',
        confirmedOrder: group.confirmedOrder || null,
      });
    }

    const {
      restaurantId,
      mealType,
      selectedCompleteCombo = null,
      memberPlatters,
      sharedExtras,
    } = req.body || {};

    const resolvedRestaurantId =
      restaurantId ||
      group.platterCustomization?.restaurantId ||
      group.selectedRestaurant;

    if (!resolvedRestaurantId || !isValidObjectId(resolvedRestaurantId)) {
      return sendError(res, 400, 'A valid restaurant is required to confirm this order.');
    }

    const restaurant = await Restaurant.findById(resolvedRestaurantId);
    if (!restaurant || !restaurant.isActive) {
      return sendError(res, 404, 'Selected restaurant not found or inactive.');
    }

    const built = buildAuthoritativeConfirmedOrder({
      group,
      restaurant,
      memberPlatters,
      sharedExtras,
      mealType,
      selectedCompleteCombo,
    });

    if (!built.ok) {
      return sendError(res, built.status || 400, built.message, {
        orderLocked: Boolean(built.orderLocked),
      });
    }

    const { confirmedOrder } = built;

    // Atomic conditional update prevents duplicate confirmation under concurrent clicks
    const updated = await Group.findOneAndUpdate(
      {
        _id: id,
        orderStatus: { $ne: 'CONFIRMED' },
        editStatus: { $ne: 'LOCKED' },
        status: { $ne: 'CONFIRMED' },
      },
      {
        $set: {
          selectedRestaurant: restaurant._id,
          mealType: confirmedOrder.mealType,
          estimatedTotal: confirmedOrder.finalTotal,
          status: 'CONFIRMED',
          orderStatus: 'CONFIRMED',
          editStatus: 'LOCKED',
          confirmedOrder,
          'platterCustomization.restaurantId': restaurant._id,
          'platterCustomization.restaurantName': restaurant.restaurantName,
          'platterCustomization.mealType': confirmedOrder.mealType,
          'platterCustomization.memberPlatters': confirmedOrder.memberPlatters,
          'platterCustomization.sharedExtras': confirmedOrder.sharedExtras,
          'platterCustomization.pricing.vegTotal': confirmedOrder.vegSubtotal,
          'platterCustomization.pricing.nonVegTotal': confirmedOrder.nonVegSubtotal,
          'platterCustomization.pricing.extraTotal': confirmedOrder.additionalSubtotal,
          'platterCustomization.pricing.finalTotal': confirmedOrder.finalTotal,
          'platterCustomization.pricing.perPersonCost': confirmedOrder.pricePerPerson,
          'platterCustomization.pricing.groupBudget': confirmedOrder.groupBudget,
          'platterCustomization.pricing.withinBudget': confirmedOrder.withinBudget,
          'platterCustomization.pricing.overBudgetBy': confirmedOrder.overBudgetBy,
          'platterCustomization.updatedAt': confirmedOrder.confirmedAt,
        },
      },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return sendError(res, 409, ORDER_LOCKED_MESSAGE, {
        orderLocked: true,
        orderStatus: 'CONFIRMED',
        editStatus: 'LOCKED',
      });
    }

    return sendSuccess(
      res,
      200,
      'Your group order has been successfully confirmed in ComboCrew.',
      updated,
      {
        orderId: confirmedOrder.orderId,
        orderStatus: 'CONFIRMED',
        editStatus: 'LOCKED',
        confirmedOrder: updated.confirmedOrder,
      }
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/groups/:id/order
 * Retrieve the locked confirmed order details for a group.
 */
exports.getConfirmedOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid group ID format.');
    }

    const group = await Group.findById(id);
    if (!group) {
      return sendError(res, 404, 'Group not found');
    }

    if (!isGroupOrderLocked(group) || !group.confirmedOrder) {
      return sendError(res, 404, 'No confirmed order found for this group yet.');
    }

    return sendSuccess(res, 200, 'Confirmed order retrieved successfully', group.confirmedOrder, {
      orderStatus: group.orderStatus,
      editStatus: group.editStatus,
    });
  } catch (error) {
    return next(error);
  }
};

exports.ORDER_LOCKED_MESSAGE = ORDER_LOCKED_MESSAGE;
exports.isGroupOrderLocked = isGroupOrderLocked;
exports.buildAuthoritativeConfirmedOrder = buildAuthoritativeConfirmedOrder;
