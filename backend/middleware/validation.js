const mongoose = require('mongoose');

/**
 * Validate whether a string is a valid MongoDB ObjectId.
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

/**
 * Validate group and individual member budgets without silently modifying values.
 * Rules:
 * - Group budget must be a finite number strictly greater than 0.
 * - Each member's individualBudget must be a finite number strictly greater than 0.
 */
function validateBudgets({ totalBudget, members = [] }) {
  const errors = [];

  if (
    typeof totalBudget !== 'number' ||
    !Number.isFinite(totalBudget) ||
    totalBudget <= 0
  ) {
    errors.push('Group totalBudget must be a valid number greater than zero.');
  }

  if (Array.isArray(members)) {
    members.forEach((member, idx) => {
      const label = member?.name ? member.name : `Member #${idx + 1}`;
      if (
        typeof member?.individualBudget !== 'number' ||
        !Number.isFinite(member.individualBudget) ||
        member.individualBudget <= 0
      ) {
        errors.push(
          `${label}: individualBudget must be a valid number greater than zero.`
        );
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Calculate combo totalPrice and pricePerPerson cleanly from items and groupSize.
 * Never mutates input items.
 */
function calculateComboPricing(items, groupSize) {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      valid: false,
      error: 'Combo must contain at least one item.',
    };
  }

  if (!Number.isInteger(groupSize) || groupSize < 2 || groupSize > 12) {
    return {
      valid: false,
      error: 'groupSize must be a whole number between 2 and 12.',
    };
  }

  let totalPrice = 0;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      return {
        valid: false,
        error: `Item "${item.itemName || i + 1}": quantity must be an integer >= 1.`,
      };
    }
    if (
      typeof item.unitPrice !== 'number' ||
      !Number.isFinite(item.unitPrice) ||
      item.unitPrice < 0
    ) {
      return {
        valid: false,
        error: `Item "${item.itemName || i + 1}": unitPrice must be a non-negative number.`,
      };
    }
    totalPrice += item.quantity * item.unitPrice;
  }

  totalPrice = Math.round(totalPrice * 100) / 100;
  const pricePerPerson = Math.round((totalPrice / groupSize) * 100) / 100;

  return {
    valid: true,
    totalPrice,
    pricePerPerson,
  };
}

/**
 * Check whether a combo's total price fits within the group's totalBudget.
 * Never alters budgets or prices; returns a clear warning when exceeded.
 */
function validateComboWithinBudget(comboTotalPrice, groupBudget) {
  if (
    typeof groupBudget !== 'number' ||
    !Number.isFinite(groupBudget) ||
    groupBudget <= 0
  ) {
    return {
      withinBudget: false,
      warning: 'Group budget must be greater than zero.',
    };
  }

  if (comboTotalPrice > groupBudget) {
    const overBy = Math.round((comboTotalPrice - groupBudget) * 100) / 100;
    return {
      withinBudget: false,
      overBy,
      warning: `Budget exceeded: Combo total (₹${comboTotalPrice}) exceeds the group budget (₹${groupBudget}) by ₹${overBy}.`,
    };
  }

  return {
    withinBudget: true,
    remainingBudget: Math.round((groupBudget - comboTotalPrice) * 100) / 100,
    warning: null,
  };
}

module.exports = {
  isValidObjectId,
  validateBudgets,
  calculateComboPricing,
  validateComboWithinBudget,
};
