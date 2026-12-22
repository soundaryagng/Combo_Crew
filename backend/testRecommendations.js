const assert = require('assert');
const mongoose = require('mongoose');
const Restaurant = require('./models/Restaurant');
const Group = require('./models/Group');
const {
  generateRecommendationsFromDocs,
  customizeAssignmentFromDocs,
} = require('./services/comboRecommendationService');

function buildTestRestaurant({ includeUnavailable = true, limitedMenu = false, missingAllergenDish = false } = {}) {
  const baseMenu = limitedMenu
    ? [
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Chicken Tikka Roll',
          category: 'Wraps & Rolls',
          dietaryType: 'Non-Veg',
          spiceLevel: 'Spicy',
          price: 200,
          available: true,
          ingredients: ['Chicken', 'Paratha'],
          allergens: ['Gluten'],
        },
      ]
    : [
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Veg Dal Khichdi Bowl',
          description: 'Light comfort bowl.',
          category: 'North Indian Bowls',
          dietaryType: 'Veg',
          spiceLevel: 'Mild',
          price: 150,
          available: true,
          ingredients: ['Lentils', 'Rice', 'Ghee'],
          allergens: ['Dairy'],
        },
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Paneer Tikka Dum Biryani',
          description: 'Saffron paneer biryani.',
          category: 'Biryani & Rice',
          dietaryType: 'Veg',
          spiceLevel: 'Medium',
          price: 190,
          available: true,
          ingredients: ['Paneer', 'Basmati Rice', 'Mint'],
          allergens: ['Dairy'],
        },
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Chilli Paneer Rice Box',
          description: 'Spicy garlic paneer rice.',
          category: 'Momos & Asian',
          dietaryType: 'Veg',
          spiceLevel: 'Spicy',
          price: 175,
          available: true,
          ingredients: ['Paneer', 'Soy Sauce', 'Rice'],
          allergens: ['Dairy', 'Soy'],
        },
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Veg Falafel Wrap',
          description: 'Crispy chickpea wrap without dairy.',
          category: 'Wraps & Rolls',
          dietaryType: 'Vegan',
          spiceLevel: 'Mild',
          price: 165,
          available: true,
          ingredients: ['Chickpeas', 'Tortilla', 'Tahini'],
          allergens: ['Gluten', 'Sesame'],
        },
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Egg Bhurji Meal',
          description: 'Spiced egg meal with paratha.',
          category: 'North Indian Bowls',
          dietaryType: 'Non-Veg',
          spiceLevel: 'Medium',
          price: 160,
          available: true,
          ingredients: ['Egg', 'Wheat Flour', 'Spices'],
          allergens: ['Egg', 'Gluten'],
        },
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Spicy Chicken Tikka Roll',
          description: 'Charred chicken tikka in paratha.',
          category: 'Wraps & Rolls',
          dietaryType: 'Non-Veg',
          spiceLevel: 'Spicy',
          price: 185,
          available: true,
          ingredients: ['Chicken', 'Wheat Flour', 'Onion'],
          allergens: ['Gluten'],
        },
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Hyderabadi Chicken Dum Biryani',
          description: 'Classic chicken dum biryani.',
          category: 'Biryani & Rice',
          dietaryType: 'Non-Veg',
          spiceLevel: 'Spicy',
          price: 215,
          available: true,
          ingredients: ['Chicken', 'Basmati Rice', 'Yogurt'],
          allergens: ['Dairy'],
        },
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Butter Chicken Bowl',
          description: 'Creamy tomato butter chicken rice.',
          category: 'North Indian Bowls',
          dietaryType: 'Non-Veg',
          spiceLevel: 'Mild',
          price: 230,
          available: true,
          ingredients: ['Chicken', 'Tomato', 'Cream', 'Rice'],
          allergens: ['Dairy'],
        },
        {
          _id: new mongoose.Types.ObjectId(),
          itemName: 'Mushroom Pepper Rice Bowl',
          description: 'Stir-fried mushroom bowl.',
          category: 'Momos & Asian',
          dietaryType: 'Veg',
          spiceLevel: 'Medium',
          price: 170,
          available: true,
          ingredients: ['Mushroom', 'Rice', 'Pepper'],
          allergens: ['Soy'],
        },
      ];

  if (includeUnavailable) {
    baseMenu.push({
      _id: new mongoose.Types.ObjectId(),
      itemName: 'Unavailable Super Saver Veg Meal',
      description: 'Ultra cheap unavailable dish that must never be picked.',
      category: 'North Indian Bowls',
      dietaryType: 'Veg',
      spiceLevel: 'Mild',
      price: 50,
      available: false,
      ingredients: ['Rice'],
      allergens: [],
    });
  }

  if (missingAllergenDish) {
    baseMenu.push({
      _id: new mongoose.Types.ObjectId(),
      itemName: 'Mystery Chef Veg Bowl',
      description: 'Incomplete allergen metadata.',
      category: 'North Indian Bowls',
      dietaryType: 'Veg',
      spiceLevel: 'Mild',
      price: 140,
      available: true,
      ingredients: [],
      allergens: [],
    });
  }

  return new Restaurant({
    _id: new mongoose.Types.ObjectId(),
    restaurantName: 'Test Kitchen One',
    location: 'North Gate',
    cuisineTypes: ['Biryani & Rice', 'North Indian Bowls'],
    isActive: true,
    menu: baseMenu,
  });
}

function makeGroup({ groupName = 'Test Squad', totalBudget, members }) {
  return new Group({
    _id: new mongoose.Types.ObjectId(),
    groupName,
    groupCode: `TST${Math.floor(100 + Math.random() * 899)}`,
    createdBy: members[0]?.name || 'Tester',
    totalMembers: members.length,
    totalBudget,
    members: members.map((m) => ({
      _id: new mongoose.Types.ObjectId(),
      preferredFoodCategories: ['North Indian Bowls'],
      spicePreference: 'Medium',
      allergies: [],
      excludedIngredients: [],
      ...m,
    })),
  });
}

async function runAllScenarios() {
  console.log('=== ComboCrew Stage 2.5: 12-Scenario Recommendation Engine Tests ===\n');
  const restaurant = buildTestRestaurant();

  // Scenario 1: All members are vegetarian
  const vegGroup = makeGroup({
    groupName: 'Pure Veg Squad',
    totalBudget: 800,
    members: [
      { name: 'V1', dietaryPreference: 'Veg', individualBudget: 200, preferredFoodCategories: ['Biryani & Rice'] },
      { name: 'V2', dietaryPreference: 'Veg', individualBudget: 200, preferredFoodCategories: ['North Indian Bowls'] },
      { name: 'V3', dietaryPreference: 'Veg', individualBudget: 200, preferredFoodCategories: ['Momos & Asian'] },
      { name: 'V4', dietaryPreference: 'Veg', individualBudget: 200, preferredFoodCategories: ['Wraps & Rolls'] },
    ],
  });
  const s1 = await generateRecommendationsFromDocs(vegGroup, restaurant);
  assert.strictEqual(s1.ok, true);
  assert(s1.recommendations.length > 0, 'Scenario 1 should generate recommendations');
  s1.recommendations.forEach((rec) => {
    rec.memberAssignments.forEach((a) => {
      assert(a.dietaryType === 'Veg' || a.dietaryType === 'Vegan', 'Veg group must only get Veg/Vegan');
    });
  });
  console.log(`[PASS] Scenario 1: All-Vegetarian group (${s1.recommendations.length} combos generated).`);

  // Scenario 2: All members are non-vegetarian
  const nvGroup = makeGroup({
    groupName: 'Non-Veg Squad',
    totalBudget: 950,
    members: [
      { name: 'NV1', dietaryPreference: 'Non-Veg', individualBudget: 240, preferredFoodCategories: ['Biryani & Rice'], spicePreference: 'Spicy' },
      { name: 'NV2', dietaryPreference: 'Non-Veg', individualBudget: 240, preferredFoodCategories: ['North Indian Bowls'], spicePreference: 'Mild' },
      { name: 'NV3', dietaryPreference: 'Non-Veg', individualBudget: 230, preferredFoodCategories: ['Wraps & Rolls'], spicePreference: 'Spicy' },
      { name: 'NV4', dietaryPreference: 'Non-Veg', individualBudget: 240, preferredFoodCategories: ['North Indian Bowls'], spicePreference: 'Medium' },
    ],
  });
  const s2 = await generateRecommendationsFromDocs(nvGroup, restaurant);
  assert.strictEqual(s2.ok, true);
  assert(s2.recommendations.length > 0);
  console.log(`[PASS] Scenario 2: All-Non-Veg group (${s2.recommendations.length} combos generated).`);

  // Scenario 3, 4, 10, 11: Exact Section 6 Mixed Group (6 members, ₹1,200, varied individual budgets, 1 Flexible)
  const mixed6Group = makeGroup({
    groupName: 'Section 6 Mixed Squad',
    totalBudget: 1200,
    members: [
      { name: 'Member 1', dietaryPreference: 'Veg', individualBudget: 180, preferredFoodCategories: ['North Indian Bowls'], spicePreference: 'Mild' },
      { name: 'Member 2', dietaryPreference: 'Veg', individualBudget: 200, preferredFoodCategories: ['Biryani & Rice'], spicePreference: 'Medium' },
      { name: 'Member 3', dietaryPreference: 'Non-Veg', individualBudget: 250, preferredFoodCategories: ['Biryani & Rice'], spicePreference: 'Spicy' },
      { name: 'Member 4', dietaryPreference: 'Non-Veg', individualBudget: 220, preferredFoodCategories: ['North Indian Bowls'], spicePreference: 'Mild' },
      { name: 'Member 5', dietaryPreference: 'Non-Veg', individualBudget: 200, preferredFoodCategories: ['Wraps & Rolls'], spicePreference: 'Spicy' },
      { name: 'Member 6', dietaryPreference: 'Flexible', individualBudget: 200, preferredFoodCategories: ['Momos & Asian'], spicePreference: 'Spicy' },
    ],
  });
  const s3 = await generateRecommendationsFromDocs(mixed6Group, restaurant);
  assert.strictEqual(s3.ok, true);
  assert.strictEqual(s3.recommendations.length, 3, 'Should generate 3 distinct recommendation types');
  const types = s3.recommendations.map((r) => r.type);
  assert.deepStrictEqual(types, ['Budget Saver', 'Balanced', 'Preference Match']);
  s3.recommendations.forEach((rec) => {
    assert(rec.totalPrice <= 1200, `${rec.type} must stay <= ₹1,200 (got ₹${rec.totalPrice})`);
    // Check Veg members only get Veg/Vegan
    assert(rec.memberAssignments[0].dietaryType === 'Veg' || rec.memberAssignments[0].dietaryType === 'Vegan');
    assert(rec.memberAssignments[1].dietaryType === 'Veg' || rec.memberAssignments[1].dietaryType === 'Vegan');
    assert(rec.explanation.length > 20, 'Explanation must be generated');
  });
  assert(
    s3.recommendations[0].totalPrice <= s3.recommendations[2].totalPrice,
    'Budget Saver should be <= Preference Match'
  );
  console.log('[PASS] Scenarios 3, 4, 10, 11: Mixed 6-student ₹1,200 group generated 3 distinct combos:');
  s3.recommendations.forEach((r) => {
    console.log(`       • ${r.type}: ₹${r.totalPrice} (₹${r.pricePerPerson}/person, score=${r.score}%)`);
  });

  // Scenario 5: Group budget is insufficient
  const lowBudgetGroup = makeGroup({
    groupName: 'Tight Budget Squad',
    totalBudget: 300,
    members: [
      { name: 'L1', dietaryPreference: 'Veg', individualBudget: 100 },
      { name: 'L2', dietaryPreference: 'Non-Veg', individualBudget: 100 },
      { name: 'L3', dietaryPreference: 'Flexible', individualBudget: 100 },
    ],
  });
  const s5 = await generateRecommendationsFromDocs(lowBudgetGroup, restaurant);
  assert.strictEqual(s5.ok, true);
  assert.strictEqual(s5.recommendations.length, 0);
  assert.strictEqual(s5.diagnostics.budgetInsufficient, true);
  assert(s5.diagnostics.shortfall > 0);
  console.log(`[PASS] Scenario 5: Insufficient budget detected honestly (${s5.diagnostics.reason}).`);

  // Scenario 6: Some menu items are unavailable
  s3.recommendations.forEach((rec) => {
    const pickedUnavailable = rec.items.some((i) => i.itemName.includes('Unavailable'));
    assert.strictEqual(pickedUnavailable, false, 'Unavailable ₹50 item must never be selected');
  });
  console.log('[PASS] Scenario 6: Unavailable dishes strictly excluded.');

  // Scenario 7: Member has excluded ingredients (Mushroom)
  const excludedGroup = makeGroup({
    groupName: 'No Mushroom Squad',
    totalBudget: 600,
    members: [
      {
        name: 'NoMush',
        dietaryPreference: 'Veg',
        individualBudget: 200,
        preferredFoodCategories: ['Momos & Asian'],
        excludedIngredients: ['Mushroom'],
      },
      {
        name: 'Friend',
        dietaryPreference: 'Veg',
        individualBudget: 200,
      },
    ],
  });
  const s7 = await generateRecommendationsFromDocs(excludedGroup, restaurant);
  assert.strictEqual(s7.ok, true);
  s7.recommendations.forEach((rec) => {
    const noMushDish = rec.memberAssignments[0].itemName;
    assert(!noMushDish.includes('Mushroom'), 'Excluded ingredient dish must not be assigned');
  });
  console.log('[PASS] Scenario 7: Excluded ingredient ("Mushroom") respected.');

  // Scenario 8: Allergy information is missing -> flagged for manual verification
  const missingAllergenRest = buildTestRestaurant({ missingAllergenDish: true });
  const allergyGroup = makeGroup({
    groupName: 'Peanut Allergy Check',
    totalBudget: 400,
    members: [
      {
        name: 'AllergicStudent',
        dietaryPreference: 'Veg',
        individualBudget: 145,
        allergies: ['Peanuts'],
      },
      {
        name: 'Buddy',
        dietaryPreference: 'Veg',
        individualBudget: 200,
      },
    ],
  });
  const s8 = await generateRecommendationsFromDocs(allergyGroup, missingAllergenRest);
  assert.strictEqual(s8.ok, true);
  // Test direct selection of Mystery Chef Veg Bowl (missing allergens)
  const mysteryDish = missingAllergenRest.menu.find((m) => m.itemName === 'Mystery Chef Veg Bowl');
  const buddyDish = missingAllergenRest.menu[0];
  const s8Custom = customizeAssignmentFromDocs({
    group: allergyGroup,
    restaurant: missingAllergenRest,
    assignments: [
      { memberId: allergyGroup.members[0]._id, menuItemId: mysteryDish._id },
      { memberId: allergyGroup.members[1]._id, menuItemId: buddyDish._id },
    ],
  });
  assert.strictEqual(s8Custom.ok, true);
  assert(s8Custom.allergenWarnings.length > 0, 'Missing allergen info must produce warning');
  console.log(`[PASS] Scenario 8: Missing allergen data flagged (${s8Custom.allergenWarnings[0]}).`);

  // Scenario 9: Restaurant has insufficient suitable dishes
  const limitedRest = buildTestRestaurant({ includeUnavailable: false, limitedMenu: true });
  const vegNeedsGroup = makeGroup({
    groupName: 'Veg Seeking Squad',
    totalBudget: 600,
    members: [
      { name: 'PureVeg', dietaryPreference: 'Veg', individualBudget: 250 },
      { name: 'Flex', dietaryPreference: 'Flexible', individualBudget: 250 },
    ],
  });
  const s9 = await generateRecommendationsFromDocs(vegNeedsGroup, limitedRest);
  assert.strictEqual(s9.ok, true);
  assert.strictEqual(s9.recommendations.length, 0);
  assert.strictEqual(s9.diagnostics.feasible, false);
  console.log(`[PASS] Scenario 9: Insufficient suitable dishes reported (${s9.diagnostics.reason}).`);

  // Scenario 12: Dish replacement changes total price correctly + rejects invalid replacements
  const chosenRec = s3.recommendations[0]; // Budget Saver
  const initialAssignments = chosenRec.memberAssignments.map((a) => ({
    memberId: a.memberId,
    menuItemId: a.menuItemId,
  }));
  const applyRes = customizeAssignmentFromDocs({
    group: mixed6Group,
    restaurant,
    assignments: initialAssignments,
  });
  assert.strictEqual(applyRes.ok, true);
  const oldTotal = applyRes.totalPrice;

  // Apply to mixed6Group in memory and replace Member 2 (Veg) from ₹150 bowl -> ₹190 Paneer Biryani (+₹40)
  applyRes.updatedAssignments.forEach((a) => {
    const m = mixed6Group.members.id(a.memberId);
    m.assignedDish = { menuItemId: a.menuItemId, itemName: a.itemName, unitPrice: a.unitPrice, dietaryType: a.dietaryType };
  });
  const paneerBiryani = restaurant.menu.find((m) => m.itemName === 'Paneer Tikka Dum Biryani');
  const vegMember1 = mixed6Group.members[0];
  const currentM1Price = vegMember1.assignedDish.unitPrice;
  const swapRes = customizeAssignmentFromDocs({
    group: mixed6Group,
    restaurant,
    memberId: vegMember1._id,
    menuItemId: paneerBiryani._id,
  });
  assert.strictEqual(swapRes.ok, true);
  assert.strictEqual(swapRes.totalPrice, oldTotal - currentM1Price + paneerBiryani.price);

  // Also ensure Veg member cannot swap to Non-Veg dish
  const chickenBiryani = restaurant.menu.find((m) => m.itemName === 'Hyderabadi Chicken Dum Biryani');
  const badSwap = customizeAssignmentFromDocs({
    group: mixed6Group,
    restaurant,
    memberId: vegMember1._id,
    menuItemId: chickenBiryani._id,
  });
  assert.strictEqual(badSwap.ok, false);
  console.log(
    `[PASS] Scenario 12: Dish replacement updated total ₹${oldTotal} -> ₹${swapRes.totalPrice} and blocked Veg->Non-Veg swap.`
  );

  console.log('\nAll 12 Stage 2.5 recommendation scenarios passed!');
}

runAllScenarios().catch((err) => {
  console.error('\n[FAIL]', err);
  process.exit(1);
});
