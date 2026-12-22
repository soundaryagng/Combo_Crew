const assert = require('assert');
const mongoose = require('mongoose');
const Restaurant = require('./models/Restaurant');
const {
  generateCompleteGroupCombosFromDocs,
} = require('./services/completeGroupComboService');

function buildTamilNaduTestRestaurant() {
  const mk = (itemName, itemRole, mealTypes, dietaryType, price, category = 'General', imageUrl = '') => ({
    _id: new mongoose.Types.ObjectId(),
    itemName,
    description: `${itemName} test item`,
    category,
    itemRole,
    mealTypes,
    dietaryType,
    price,
    available: true,
    ingredients: [],
    allergens: [],
    spiceLevel: 'Medium',
    imageUrl,
  });

  return new Restaurant({
    _id: new mongoose.Types.ObjectId(),
    restaurantName: 'Madurai Virundhu Kitchen (Sample)',
    location: 'East Gate',
    cuisineTypes: ['Tamil Nadu', 'South Indian'],
    isActive: true,
    menu: [
      // Breakfast
      mk('Idli', 'Main Dish', ['Breakfast', 'Dinner'], 'Veg', 45, 'Tiffin & Breakfast', '/images/dishes/idli.jpg'),
      mk('Plain Dosa', 'Main Dish', ['Breakfast', 'Dinner'], 'Veg', 60, 'Tiffin & Breakfast'),
      mk('Masala Dosa', 'Main Dish', ['Breakfast', 'Dinner'], 'Veg', 85, 'Tiffin & Breakfast', '/images/dishes/masala-dosa.jpg'),
      mk('Ven Pongal', 'Main Dish', ['Breakfast'], 'Veg', 75, 'Tiffin & Breakfast', '/images/dishes/pongal.jpg'),
      mk('Poori', 'Main Dish', ['Breakfast'], 'Veg', 70, 'Tiffin & Breakfast'),
      mk('Egg Dosa', 'Main Dish', ['Breakfast', 'Dinner'], 'Non-Veg', 95, 'Tiffin & Breakfast', '/images/dishes/egg-dosa.jpg'),
      mk('Omelette', 'Main Dish', ['Breakfast', 'Dinner'], 'Non-Veg', 55, 'Tiffin & Breakfast'),
      // Lunch
      mk('Tamil Nadu Veg Meals', 'Main Dish', ['Lunch'], 'Veg', 130, 'Meals & Rice', '/images/dishes/veg-meals.jpg'),
      mk('Sambar Rice', 'Main Dish', ['Lunch'], 'Veg', 90, 'Meals & Rice'),
      mk('Curd Rice', 'Main Dish', ['Lunch'], 'Veg', 75, 'Meals & Rice'),
      mk('Lemon Rice', 'Main Dish', ['Lunch'], 'Veg', 75, 'Meals & Rice'),
      mk('Veg Biryani', 'Main Dish', ['Lunch', 'Dinner'], 'Veg', 140, 'Biryani & Rice'),
      mk('Chicken Biryani', 'Main Dish', ['Lunch', 'Dinner'], 'Non-Veg', 190, 'Biryani & Rice', '/images/dishes/chicken-biryani.jpg'),
      mk('Mutton Biryani', 'Main Dish', ['Lunch', 'Dinner'], 'Non-Veg', 250, 'Biryani & Rice'),
      mk('Egg Biryani', 'Main Dish', ['Lunch', 'Dinner'], 'Non-Veg', 145, 'Biryani & Rice'),
      mk('Fish Curry Meals', 'Main Dish', ['Lunch'], 'Non-Veg', 185, 'Meals & Rice'),
      // Dinner
      mk('Parotta', 'Main Dish', ['Dinner', 'Lunch'], 'Veg', 60, 'Parotta & Breads', '/images/dishes/parotta.jpg'),
      mk('Chapati', 'Main Dish', ['Dinner', 'Breakfast'], 'Veg', 55, 'Parotta & Breads'),
      mk('Veg Kothu Parotta', 'Main Dish', ['Dinner'], 'Veg', 120, 'Parotta & Breads'),
      mk('Chicken Kothu Parotta', 'Main Dish', ['Dinner'], 'Non-Veg', 170, 'Parotta & Breads', '/images/dishes/kothu-parotta.jpg'),
      mk('Egg Kothu Parotta', 'Main Dish', ['Dinner'], 'Non-Veg', 135, 'Parotta & Breads'),
      mk('Chicken Fried Rice', 'Main Dish', ['Dinner', 'Lunch'], 'Non-Veg', 155, 'Biryani & Rice'),
      // Sides
      mk('Sambar', 'Side Dish', ['Breakfast', 'Lunch', 'Dinner'], 'Vegan', 25, 'Side Dishes'),
      mk('Coconut Chutney', 'Side Dish', ['Breakfast', 'Dinner'], 'Vegan', 20, 'Side Dishes'),
      mk('Medu Vada', 'Side Dish', ['Breakfast', 'Dinner'], 'Vegan', 25, 'Side Dishes'),
      mk('Poriyal', 'Side Dish', ['Lunch'], 'Vegan', 30, 'Side Dishes'),
      mk('Kootu', 'Side Dish', ['Lunch'], 'Vegan', 35, 'Side Dishes'),
      mk('Appalam', 'Side Dish', ['Lunch'], 'Vegan', 15, 'Side Dishes'),
      mk('Onion Raita', 'Side Dish', ['Lunch', 'Dinner'], 'Veg', 25, 'Side Dishes'),
      mk('Brinjal Curry', 'Side Dish', ['Lunch', 'Dinner'], 'Vegan', 40, 'Side Dishes'),
      mk('Veg Kurma', 'Side Dish', ['Dinner', 'Breakfast', 'Lunch'], 'Vegan', 45, 'Side Dishes'),
      mk('Salna', 'Side Dish', ['Dinner', 'Lunch'], 'Vegan', 35, 'Side Dishes'),
      mk('Kalakki', 'Side Dish', ['Breakfast', 'Dinner'], 'Non-Veg', 35, 'Side Dishes'),
      mk('Boiled Egg', 'Side Dish', ['Breakfast', 'Lunch', 'Dinner'], 'Non-Veg', 20, 'Side Dishes'),
      // Unavailable item that must NEVER appear
      {
        _id: new mongoose.Types.ObjectId(),
        itemName: 'Unavailable Cheap Special',
        category: 'Meals & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Lunch', 'Dinner'],
        dietaryType: 'Veg',
        price: 10,
        available: false,
        ingredients: [],
        allergens: [],
      },
    ],
  });
}

function buildPureVegRestaurant() {
  return new Restaurant({
    _id: new mongoose.Types.ObjectId(),
    restaurantName: 'Pure Veg Bhavan',
    location: 'South Gate',
    cuisineTypes: ['South Indian'],
    isActive: true,
    menu: [
      {
        _id: new mongoose.Types.ObjectId(),
        itemName: 'Tamil Nadu Veg Meals',
        category: 'Meals & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Veg',
        price: 120,
        available: true,
      },
    ],
  });
}

function assertComboInvariants(combo, expectedVeg, expectedNonVeg, expectedMeal, expectedRestId) {
  const expectedTotal = expectedVeg + expectedNonVeg;
  assert.strictEqual(combo.restaurantId, String(expectedRestId), 'Must use single selected restaurant');
  assert.strictEqual(combo.mealType, expectedMeal, 'Must match selected mealType');
  assert.strictEqual(combo.vegCount, expectedVeg, 'Must match vegCount');
  assert.strictEqual(combo.nonVegCount, expectedNonVeg, 'Must match nonVegCount');
  assert.strictEqual(combo.totalMembers, expectedTotal, 'Must serve all group members');
  assert.strictEqual(combo.memberPlatters.length, expectedTotal, 'memberPlatters must match totalMembers');

  // Verify Veg section strictly Veg/Vegan with exact count
  if (expectedVeg > 0) {
    assert(combo.vegSection, 'vegSection must be present when vegCount > 0');
    const vegMainQty = combo.vegSection.mainDishes.reduce((s, i) => s + i.quantity, 0);
    assert.strictEqual(vegMainQty, expectedVeg, 'Veg main dish qty must equal vegCount');
    combo.vegSection.items.forEach((item) => {
      assert(item.dietaryType === 'Veg' || item.dietaryType === 'Vegan', `Veg section item "${item.itemName}" must be Veg/Vegan`);
      assert(!item.itemName.includes('Unavailable'), 'Unavailable items must be excluded');
    });
  } else {
    assert.strictEqual(combo.vegSection, null, 'vegSection must be null when vegCount === 0');
    assert.strictEqual(combo.vegSubtotal, 0, 'vegSubtotal must be 0 when vegCount === 0');
  }

  // Verify Non-Veg section strictly Non-Veg (mains AND sides!) with exact count
  if (expectedNonVeg > 0) {
    assert(combo.nonVegSection, 'nonVegSection must be present when nonVegCount > 0');
    const nvMainQty = combo.nonVegSection.mainDishes.reduce((s, i) => s + i.quantity, 0);
    assert.strictEqual(nvMainQty, expectedNonVeg, 'Non-Veg main dish qty must equal nonVegCount');
    combo.nonVegSection.items.forEach((item) => {
      assert.strictEqual(item.dietaryType, 'Non-Veg', `Non-Veg section item "${item.itemName}" MUST be Non-Veg (found ${item.dietaryType})`);
      assert(!item.itemName.includes('Unavailable'), 'Unavailable items must be excluded');
    });
  } else {
    assert.strictEqual(combo.nonVegSection, null, 'nonVegSection must be null when nonVegCount === 0');
    assert.strictEqual(combo.nonVegSubtotal, 0, 'nonVegSubtotal must be 0 when nonVegCount === 0');
  }

  // Verify price math honesty
  const expectedSum = Math.round((combo.vegSubtotal + combo.nonVegSubtotal + combo.additionalSubtotal) * 100) / 100;
  assert.strictEqual(combo.totalPrice, expectedSum, 'totalPrice must equal vegSubtotal + nonVegSubtotal + additionalSubtotal');
  assert.strictEqual(combo.pricePerPerson, Math.round((expectedSum / expectedTotal) * 100) / 100, 'pricePerPerson math mismatch');

  if (combo.groupBudget > 0) {
    assert.strictEqual(combo.withinBudget, combo.totalPrice <= combo.groupBudget, 'withinBudget flag must be honest');
    if (!combo.withinBudget) {
      assert(combo.overBudgetBy > 0, 'overBudgetBy must be positive when over budget');
    }
  }
}

async function runTests() {
  console.log('=== ComboCrew Complete Group Combo Engine Tests (Scenarios A–E) ===\n');
  const rest = buildTamilNaduTestRestaurant();
  const vegOnlyRest = buildPureVegRestaurant();

  // Scenario A: 5 members (2 Veg + 3 Non-Veg), Lunch, Medium budget (₹975 = 5 * 195)
  const sA = generateCompleteGroupCombosFromDocs({
    restaurant: rest,
    vegCount: 2,
    nonVegCount: 3,
    mealType: 'Lunch',
    budgetLevel: 'Medium',
    totalBudget: 975,
  });
  assert.strictEqual(sA.ok, true);
  assert(sA.combos.length >= 3, `Scenario A should generate >= 3 distinct complete combos (got ${sA.combos.length})`);
  const sigsA = new Set();
  sA.combos.forEach((c) => {
    assertComboInvariants(c, 2, 3, 'Lunch', rest._id);
    const sig = c.memberPlatters.map((p) => p.mainItems.map((i) => i.itemName).join(',') + ':' + p.sideItems.map((i) => i.itemName).join(',')).sort().join('|');
    assert(!sigsA.has(sig), `Duplicate complete combo found: ${c.comboName}`);
    sigsA.add(sig);
  });
  console.log(`[PASS] Scenario A: 5 members (2 Veg + 3 Non-Veg, Lunch, Medium ₹975) -> ${sA.combos.length} distinct complete combos:`);
  sA.combos.forEach((c) => {
    console.log(`       • ${c.comboName}: Veg ₹${c.vegSubtotal} + Non-Veg ₹${c.nonVegSubtotal} = ₹${c.totalPrice} (₹${c.pricePerPerson}/person) [${c.budgetStatus}]`);
  });

  // Scenario B: 4 members (4 Veg + 0 Non-Veg), Breakfast (₹500 = 4 * 125)
  const sB = generateCompleteGroupCombosFromDocs({
    restaurant: rest,
    vegCount: 4,
    nonVegCount: 0,
    mealType: 'Breakfast',
    budgetLevel: 'Medium',
    totalBudget: 500,
  });
  assert.strictEqual(sB.ok, true);
  assert(sB.combos.length >= 3, 'Scenario B should generate >= 3 veg-only breakfast combos');
  sB.combos.forEach((c) => assertComboInvariants(c, 4, 0, 'Breakfast', rest._id));
  console.log(`[PASS] Scenario B: 4 members (4 Veg + 0 Non-Veg, Breakfast) -> ${sB.combos.length} Veg-only complete combos.`);

  // Scenario C: 6 members (0 Veg + 6 Non-Veg), Dinner (₹1080 = 6 * 180)
  const sC = generateCompleteGroupCombosFromDocs({
    restaurant: rest,
    vegCount: 0,
    nonVegCount: 6,
    mealType: 'Dinner',
    budgetLevel: 'Medium',
    totalBudget: 1080,
  });
  assert.strictEqual(sC.ok, true);
  assert(sC.combos.length >= 3, 'Scenario C should generate >= 3 non-veg-only dinner combos');
  sC.combos.forEach((c) => assertComboInvariants(c, 0, 6, 'Dinner', rest._id));
  console.log(`[PASS] Scenario C: 6 members (0 Veg + 6 Non-Veg, Dinner) -> ${sC.combos.length} Non-Veg-only complete combos.`);

  // Scenario D: 3 members (1 Veg + 2 Non-Veg), Lunch (₹585 = 3 * 195)
  const sD = generateCompleteGroupCombosFromDocs({
    restaurant: rest,
    vegCount: 1,
    nonVegCount: 2,
    mealType: 'Lunch',
    budgetLevel: 'Medium',
    totalBudget: 585,
  });
  assert.strictEqual(sD.ok, true);
  assert(sD.combos.length >= 3, 'Scenario D should generate >= 3 mixed lunch combos');
  sD.combos.forEach((c) => assertComboInvariants(c, 1, 2, 'Lunch', rest._id));
  console.log(`[PASS] Scenario D: 3 members (1 Veg + 2 Non-Veg, Lunch) -> ${sD.combos.length} mixed complete combos.`);

  // Scenario E: Select one complete group combo and simulate customize (replace, qty change, recalculate)
  const chosen = sA.combos.find((c) => c.categoryTag === 'Traditional Tamil Feast') || sA.combos[0];
  const origTotal = chosen.totalPrice;
  const clonedPlatters = JSON.parse(JSON.stringify(chosen.memberPlatters));
  const vegPlatter = clonedPlatters.find((p) => p.dietaryPreference === 'Veg');
  const nvPlatter = clonedPlatters.find((p) => p.dietaryPreference === 'Non-Veg');
  assert(vegPlatter && nvPlatter, 'Chosen combo must have both Veg and Non-Veg member platters');

  // Replace Veg platter main with Veg Biryani (₹140) and add 1 extra Onion Raita (₹25) to the SAME Veg platter
  const oldVegPrice = vegPlatter.mainItems[0].unitPrice;
  const vegBiryani = rest.menu.find((m) => m.itemName === 'Veg Biryani');
  const raita = rest.menu.find((m) => m.itemName === 'Onion Raita');

  vegPlatter.mainItems[0] = {
    ...vegPlatter.mainItems[0],
    menuItemId: String(vegBiryani._id),
    itemName: vegBiryani.itemName,
    unitPrice: vegBiryani.price,
    subtotal: vegBiryani.price,
    isReplaced: true,
    priceDiff: vegBiryani.price - oldVegPrice,
  };
  vegPlatter.extraItems.push({
    menuItemId: String(raita._id),
    itemName: raita.itemName,
    unitPrice: raita.price,
    quantity: 1,
    subtotal: raita.price,
    isAdded: true,
  });

  const newTotal = Math.round(
    clonedPlatters.reduce(
      (s, p) =>
        s +
        [...p.mainItems, ...p.sideItems, ...p.extraItems].reduce(
          (ps, i) => ps + i.unitPrice * i.quantity,
          0
        ),
      0
    ) * 100
  ) / 100;
  const expectedNewTotal = Math.round((origTotal - oldVegPrice + vegBiryani.price + raita.price) * 100) / 100;
  assert.strictEqual(newTotal, expectedNewTotal, 'Customized total must match exact price delta');
  console.log(`[PASS] Scenario E: Customize simulation ₹${origTotal} -> ₹${newTotal} (delta ${newTotal - origTotal >= 0 ? '+' : ''}₹${newTotal - origTotal}).`);

  // Same-restaurant validation: Pure Veg restaurant cannot fulfill 2 Veg + 3 Non-Veg
  const infeasible = generateCompleteGroupCombosFromDocs({
    restaurant: vegOnlyRest,
    vegCount: 2,
    nonVegCount: 3,
    mealType: 'Lunch',
    budgetLevel: 'Medium',
    totalBudget: 975,
  });
  assert.strictEqual(infeasible.ok, true);
  assert.strictEqual(infeasible.combos.length, 0, 'Must NOT invent Non-Veg combos at a Veg-only restaurant');
  assert.strictEqual(infeasible.diagnostics.feasible, false);
  console.log(`[PASS] Single-Restaurant Validation: ${infeasible.diagnostics.reason}`);

  // Verify over-budget is never hidden
  const tightBudget = generateCompleteGroupCombosFromDocs({
    restaurant: rest,
    vegCount: 2,
    nonVegCount: 3,
    mealType: 'Lunch',
    budgetLevel: 'Low',
    totalBudget: 400,
  });
  assert(tightBudget.combos.every((c) => c.withinBudget === false && c.overBudgetBy > 0));
  console.log(`[PASS] Budget Honesty: Tight ₹400 budget cleanly flags all ${tightBudget.combos.length} combos as Over Budget.`);

  console.log('\nAll Complete Group Combo tests passed!');
}

runTests().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
