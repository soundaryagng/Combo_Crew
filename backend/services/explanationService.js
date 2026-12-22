/**
 * Explanation Service for ComboCrew Recommendations
 *
 * IMPORTANT:
 * - All prices, quantities, scores, and menu items are already calculated
 *   deterministically by comboRecommendationService.js.
 * - This layer ONLY explains the pre-calculated recommendation in clear English.
 * - It never invents dishes, modifies prices, or exposes API keys to the frontend.
 */

function formatCurrency(amount) {
  return `₹${Math.round(Number(amount || 0))}`;
}

/**
 * Generate a transparent template-based explanation for a calculated combo.
 */
function buildTemplateExplanation({
  type,
  restaurantName,
  group,
  items,
  memberAssignments,
  totalPrice,
  pricePerPerson,
  score,
  allRecommendations = [],
}) {
  const memberCount = memberAssignments.length;
  const vegCount = memberAssignments.filter(
    (m) => m.dietaryPreference === 'Veg'
  ).length;
  const nonVegCount = memberAssignments.filter(
    (m) => m.dietaryPreference === 'Non-Veg'
  ).length;
  const flexCount = memberAssignments.filter(
    (m) => m.dietaryPreference === 'Flexible'
  ).length;

  const dietParts = [];
  if (vegCount > 0) dietParts.push(`${vegCount} Veg`);
  if (nonVegCount > 0) dietParts.push(`${nonVegCount} Non-Veg`);
  if (flexCount > 0) dietParts.push(`${flexCount} Flexible`);

  const withinIndividualCount = memberAssignments.filter(
    (m) => m.withinIndividualBudget
  ).length;

  const remaining = Math.max(0, Math.round((group.totalBudget - totalPrice) * 100) / 100);

  let strategyNote = '';
  if (type === 'Budget Saver') {
    strategyNote = `Prioritizes the most affordable eligible dishes at ${restaurantName}, keeping ${formatCurrency(
      remaining
    )} below your ${formatCurrency(group.totalBudget)} cap.`;
  } else if (type === 'Balanced') {
    strategyNote = `Balances dish variety (${items.length} distinct menu selections), individual taste scores (${score}% match), and budget comfort.`;
  } else {
    strategyNote = `Maximizes category, spice, and dietary alignment (${score}% match) while staying within your ${formatCurrency(
      group.totalBudget
    )} group budget.`;
  }

  // Compare with other generated options if present
  let diffNote = '';
  const cheaperAlt = allRecommendations.find(
    (r) => r.type !== type && r.totalPrice < totalPrice
  );
  const pricierAlt = allRecommendations.find(
    (r) => r.type !== type && r.totalPrice > totalPrice
  );

  if (type === 'Budget Saver' && pricierAlt) {
    diffNote = ` Saves ${formatCurrency(
      pricierAlt.totalPrice - totalPrice
    )} compared to the ${pricierAlt.type} option.`;
  } else if (cheaperAlt) {
    diffNote = ` Costs ${formatCurrency(
      totalPrice - cheaperAlt.totalPrice
    )} more than ${cheaperAlt.type} in exchange for closer preference matching.`;
  }

  const allergyCount = memberAssignments.filter(
    (m) => m.allergyVerificationRequired
  ).length;
  const allergyNote =
    allergyCount > 0
      ? ` Note: ${allergyCount} dish assignment(s) lack complete allergen data and require manual confirmation.`
      : '';

  return (
    `Built for ${memberCount} members (${dietParts.join(', ')}) at ${restaurantName}. ` +
    `${strategyNote} Total is ${formatCurrency(totalPrice)} (${formatCurrency(
      pricePerPerson
    )}/person), fitting ${withinIndividualCount}/${memberCount} individual budgets.${diffNote}${allergyNote}`
  );
}

/**
 * Generate explanations for every recommendation in the result list.
 * Uses an optional backend-only AI provider hook if configured, otherwise
 * falls back deterministically to buildTemplateExplanation.
 */
async function attachExplanations({
  recommendations,
  group,
  restaurant,
}) {
  // Note: Even if an external AI API key is added in future stages,
  // prices and items remain locked to the deterministic calculation output.
  return recommendations.map((rec) => ({
    ...rec,
    explanation: buildTemplateExplanation({
      ...rec,
      restaurantName: restaurant.restaurantName,
      group,
      allRecommendations: recommendations,
    }),
  }));
}

module.exports = {
  buildTemplateExplanation,
  attachExplanations,
};
