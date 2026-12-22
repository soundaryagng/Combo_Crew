const { sendSuccess, sendError } = require('../middleware/errorMiddleware');
const {
  generateRecommendations,
  customizeRecommendation,
} = require('../services/comboRecommendationService');
const {
  generateCompleteGroupCombos,
} = require('../services/completeGroupComboService');

/**
 * POST /api/recommendations/generate
 * Generate up to 3 smart combo recommendations (Budget Saver, Balanced, Preference Match)
 * using real MongoDB Group and Restaurant menu records.
 */
exports.generateComboRecommendations = async (req, res, next) => {
  try {
    const { groupId, restaurantId } = req.body || {};

    if (!groupId) {
      return sendError(res, 400, 'groupId is required to generate recommendations.');
    }

    const result = await generateRecommendations({ groupId, restaurantId });
    if (!result.ok) {
      return sendError(res, result.status || 400, result.message, {
        diagnostics: result.diagnostics || null,
      });
    }

    const message =
      result.recommendations.length > 0
        ? 'Recommendations generated successfully'
        : result.diagnostics?.reason ||
          'No suitable combinations found within current constraints.';

    return sendSuccess(res, 200, message, {
      groupId: result.group._id,
      groupName: result.group.groupName,
      totalMembers: result.group.members.length,
      totalBudget: result.group.totalBudget,
      restaurant: {
        _id: result.restaurant._id,
        restaurantName: result.restaurant.restaurantName,
        location: result.restaurant.location,
      },
      recommendations: result.recommendations,
      diagnostics: result.diagnostics,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/recommendations/customize
 * Independently validate and save either a selected recommendation's assignments
 * or a single member dish replacement on the backend.
 */
exports.customizeRecommendedCombo = async (req, res, next) => {
  try {
    const { groupId, restaurantId, memberId, menuItemId, assignments } =
      req.body || {};

    if (!groupId) {
      return sendError(res, 400, 'groupId is required.');
    }

    if (!assignments && (!memberId || !menuItemId)) {
      return sendError(
        res,
        400,
        'Provide either assignments array or memberId and menuItemId.'
      );
    }

    const result = await customizeRecommendation({
      groupId,
      restaurantId,
      memberId,
      menuItemId,
      assignments,
    });

    if (!result.ok) {
      return sendError(res, result.status || 400, result.message, {
        budgetExceeded: result.budgetExceeded || false,
        totalPrice: result.totalPrice,
        pricePerPerson: result.pricePerPerson,
        groupBudget: result.groupBudget,
        overBy: result.overBy,
      });
    }

    return sendSuccess(
      res,
      200,
      'Customized combo validated and saved successfully',
      result.group,
      {
        pricing: result.pricing,
        allergenWarnings: result.allergenWarnings,
      }
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/recommendations/complete-combos
 * Generate up to 5 COMPLETE GROUP FOOD COMBOS for one restaurant using group-level
 * Veg/Non-Veg counts, meal type, budget level, and real MongoDB menu prices.
 */
exports.generateCompleteGroupCombosController = async (req, res, next) => {
  try {
    const result = await generateCompleteGroupCombos(req.body || {});
    if (!result.ok) {
      return sendError(res, result.status || 400, result.message || 'Unable to generate complete group combos.', {
        diagnostics: result.diagnostics || null,
      });
    }

    const message =
      result.combos.length > 0
        ? `Generated ${result.combos.length} complete group combo option(s)`
        : result.diagnostics?.reason || 'No valid complete group combo available at this restaurant.';

    return sendSuccess(res, 200, message, {
      group: result.group,
      restaurant: result.restaurant,
      combos: result.combos,
      diagnostics: result.diagnostics,
    });
  } catch (error) {
    return next(error);
  }
};
