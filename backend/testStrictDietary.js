const assert = require('assert');
const mongoose = require('mongoose');
const Restaurant = require('./models/Restaurant');
const Group = require('./models/Group');
const {
  classifyDietaryStatus,
  checkStrictDietaryMatch,
} = require('./utils/dietaryRules');
const {
  generateCompleteGroupCombosFromDocs,
} = require('./services/completeGroupComboService');
const {
  savePlatterCustomization,
  ORDER_LOCKED_MESSAGE,
} = require('./controllers/groupController');

function makeMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(p) {
      this.body = p;
      return this;
    },
  };
}

function buildStrictTestRestaurant() {
  const mk = (itemName, itemRole, mealTypes, dietaryType, price, ingredients = []) => ({
    _id: new mongoose.Types.ObjectId(),
    itemName,
    category: itemRole === 'Side Dish' ? 'Side Dishes' : 'Main',
    itemRole,
    mealTypes,
    dietaryType,
    price,
    available: true,
    ingredients,
    allergens: [],
  });

  const menu = [
    mk('Idli', 'Main Dish', ['Breakfast', 'Dinner'], 'Veg', 45, ['Rice', 'Urad Dal']),
    mk('Parotta', 'Main Dish', ['Dinner', 'Lunch'], 'Veg', 60, ['Maida', 'Oil']),
    mk('Chicken Kothu Parotta', 'Main Dish', ['Dinner'], 'Non-Veg', 170, ['Chicken', 'Egg', 'Parotta']),
    mk('Chicken Biryani', 'Main Dish', ['Lunch', 'Dinner'], 'Non-Veg', 190, ['Chicken', 'Rice']),
    mk('Sambar', 'Side Dish', ['Breakfast', 'Lunch', 'Dinner'], 'Vegan', 25, ['Toor Dal', 'Tamarind']),
    mk('Pickle', 'Side Dish', ['Lunch', 'Dinner'], 'Vegan', 15, ['Mango', 'Oil']),
    mk('Poriyal', 'Side Dish', ['Lunch', 'Dinner'], 'Vegan', 30, ['Beans', 'Coconut']),
    mk('Rasam', 'Side Dish', ['Lunch', 'Dinner'], 'Vegan', 20, ['Tamarind', 'Pepper']),
    mk('Kootu', 'Side Dish', ['Lunch', 'Dinner'], 'Vegan', 35, ['Dal', 'Vegetables']),
    mk('Coconut Chutney', 'Side Dish', ['Breakfast', 'Dinner'], 'Vegan', 20, ['Coconut']),
    mk('Gobi 65', 'Side Dish', ['Dinner', 'Lunch'], 'Veg', 110, ['Cauliflower', 'Spices']),
    mk('Paneer 65', 'Side Dish', ['Dinner', 'Lunch'], 'Veg', 135, ['Paneer', 'Spices']),
    mk('Chicken 65', 'Side Dish', ['Dinner', 'Lunch'], 'Non-Veg', 160, ['Chicken', 'Spices']),
    mk('Fish Fry', 'Side Dish', ['Lunch', 'Dinner'], 'Non-Veg', 150, ['Fish', 'Spices']),
    mk('Kalakki', 'Side Dish', ['Breakfast', 'Dinner'], 'Non-Veg', 35, ['Egg', 'Pepper']),
    mk('Boiled Egg', 'Side Dish', ['Breakfast', 'Lunch', 'Dinner'], 'Non-Veg', 20, ['Egg']),
    // Contradictory item: labeled Veg yet contains egg -> must be UNKNOWN!
    {
      _id: new mongoose.Types.ObjectId(),
      itemName: 'Special Mystery Gravy',
      category: 'Side Dishes',
      itemRole: 'Side Dish',
      mealTypes: ['Dinner'],
      dietaryType: 'Veg',
      price: 50,
      available: true,
      ingredients: ['Egg', 'Onion', 'Spices'],
      allergens: ['Egg'],
    },
    // Unverified missing dietaryType item (plain JS object simulating unverified DB row)
  ];

  const rest = new Restaurant({
    _id: new mongoose.Types.ObjectId(),
    restaurantName: 'Strict Separation Test Kitchen',
    location: 'Test',
    cuisineTypes: ['Tamil Nadu'],
    isActive: true,
    menu,
  });

  // Add raw unverified item (missing dietaryType) directly to simulate dirty DB record
  const unknownItem = {
    _id: new mongoose.Types.ObjectId(),
    itemName: 'Chef Secret Fry',
    category: 'Side Dishes',
    itemRole: 'Side Dish',
    mealTypes: ['Dinner'],
    dietaryType: '',
    price: 90,
    available: true,
    ingredients: [],
    allergens: [],
  };

  return { rest, unknownItem };
}

async function runTests() {
  console.log('=== ComboCrew Strict Veg & Non-Veg Separation Test Suite ===\n');
  const { rest, unknownItem } = buildStrictTestRestaurant();
  const byName = (name) => rest.menu.find((i) => i.itemName === name);

  // Mandatory Table Tests
  const cases = [
    ['Veg', 'Sambar', true],
    ['Veg', 'Gobi 65', true],
    ['Veg', 'Chicken 65', false],
    ['Non-Veg', 'Chicken 65', true],
    ['Non-Veg', 'Fish Fry', true],
    ['Non-Veg', 'Sambar', false],
    ['Non-Veg', 'Pickle', false],
    ['Non-Veg', 'Poriyal', false],
    ['Non-Veg', 'Rasam', false],
    ['Non-Veg', 'Kootu', false],
    ['Non-Veg', 'Coconut Chutney', false],
    ['Non-Veg', 'Paneer 65', false],
    ['Non-Veg', 'Gobi 65', false],
  ];

  for (const [diet, itemName, expectedAllowed] of cases) {
    const item = byName(itemName);
    const res = checkStrictDietaryMatch(item, diet, `${diet} Member`);
    assert.strictEqual(
      res.allowed,
      expectedAllowed,
      `${diet} + ${itemName}: expected allowed=${expectedAllowed}, got ${res.allowed} (${res.reason})`
    );
    console.log(`[PASS] ${diet} + ${itemName} -> ${expectedAllowed ? 'ALLOWED' : 'REJECTED'}`);
  }

  // Contradictory metadata (Veg label with Egg ingredient) -> UNKNOWN & rejected for both!
  const mystery = byName('Special Mystery Gravy');
  assert.strictEqual(classifyDietaryStatus(mystery), 'UNKNOWN');
  assert.strictEqual(checkStrictDietaryMatch(mystery, 'Veg').allowed, false);
  assert.strictEqual(checkStrictDietaryMatch(mystery, 'Non-Veg').allowed, false);
  console.log('[PASS] Contradictory item (Veg label + Egg ingredient) -> UNKNOWN (hidden & rejected for both).');

  // Missing dietary classification -> UNKNOWN & rejected for both!
  assert.strictEqual(classifyDietaryStatus(unknownItem), 'UNKNOWN');
  assert.strictEqual(checkStrictDietaryMatch(unknownItem, 'Veg').allowed, false);
  assert.strictEqual(checkStrictDietaryMatch(unknownItem, 'Non-Veg').allowed, false);
  console.log('[PASS] Unknown dietary classification -> UNKNOWN (hidden & rejected for both).');

  // Egg strictly classified as Non-Veg
  assert.strictEqual(classifyDietaryStatus(byName('Boiled Egg')), 'Non-Veg');
  assert.strictEqual(classifyDietaryStatus(byName('Kalakki')), 'Non-Veg');
  assert.strictEqual(checkStrictDietaryMatch(byName('Boiled Egg'), 'Veg').allowed, false);
  assert.strictEqual(checkStrictDietaryMatch(byName('Kalakki'), 'Non-Veg').allowed, true);
  console.log('[PASS] Egg items strictly classified as Non-Veg (blocked from Veg).');

  // Mixed group: 2 Veg + 3 Non-Veg, Dinner
  const mixed = generateCompleteGroupCombosFromDocs({
    restaurant: rest,
    vegCount: 2,
    nonVegCount: 3,
    mealType: 'Dinner',
    budgetLevel: 'Medium',
    totalBudget: 1200,
  });
  assert.strictEqual(mixed.ok, true);
  assert(mixed.combos.length >= 2, 'Expected multiple distinct Dinner combos');

  const prohibitedInNonVeg = ['Sambar', 'Pickle', 'Poriyal', 'Rasam', 'Kootu', 'Coconut Chutney', 'Gobi 65', 'Paneer 65'];
  mixed.combos.forEach((combo) => {
    assert(combo.vegSection && combo.nonVegSection, 'Both sections required');
    assert.strictEqual(combo.vegSection.mainDishes.reduce((s, i) => s + i.quantity, 0), 2);
    assert.strictEqual(combo.nonVegSection.mainDishes.reduce((s, i) => s + i.quantity, 0), 3);

    combo.vegSection.items.forEach((item) => {
      assert.strictEqual(classifyDietaryStatus(item), 'Veg', `Veg section leaked non-veg item: ${item.itemName}`);
    });
    combo.nonVegSection.items.forEach((item) => {
      assert.strictEqual(classifyDietaryStatus(item), 'Non-Veg', `Non-Veg section leaked veg item: ${item.itemName}`);
      assert(!prohibitedInNonVeg.includes(item.itemName), `PROHIBITED veg side leaked into Non-Veg section: ${item.itemName}`);
    });
    const vegTotal = combo.vegSection.items.reduce((s, i) => s + i.subtotal, 0);
    const nvTotal = combo.nonVegSection.items.reduce((s, i) => s + i.subtotal, 0);
    assert.strictEqual(combo.vegSubtotal, Math.round(vegTotal * 100) / 100);
    assert.strictEqual(combo.nonVegSubtotal, Math.round(nvTotal * 100) / 100);
    assert.strictEqual(combo.totalPrice, Math.round((vegTotal + nvTotal) * 100) / 100);
  });
  console.log(`[PASS] Mixed 2 Veg + 3 Non-Veg Dinner generated ${mixed.combos.length} strictly separated complete combos.`);

  // Backend controller checks: sharedExtras rejected, Non-Veg + Sambar rejected, locked order rejected
  const group = new Group({
    _id: new mongoose.Types.ObjectId(),
    groupName: 'Strict Crew',
    groupCode: 'CR5555',
    createdBy: 'V1',
    totalMembers: 5,
    totalBudget: 1200,
    mealType: 'Dinner',
    members: [
      { _id: new mongoose.Types.ObjectId(), name: 'V1', dietaryPreference: 'Veg', individualBudget: 200 },
      { _id: new mongoose.Types.ObjectId(), name: 'V2', dietaryPreference: 'Veg', individualBudget: 200 },
      { _id: new mongoose.Types.ObjectId(), name: 'NV1', dietaryPreference: 'Non-Veg', individualBudget: 260 },
      { _id: new mongoose.Types.ObjectId(), name: 'NV2', dietaryPreference: 'Non-Veg', individualBudget: 260 },
      { _id: new mongoose.Types.ObjectId(), name: 'NV3', dietaryPreference: 'Non-Veg', individualBudget: 260 },
    ],
    orderStatus: 'EDITABLE',
    editStatus: 'OPEN',
  });

  const origG = Group.findById;
  const origR = Restaurant.findById;
  Group.findById = async () => group;
  Restaurant.findById = async () => rest;
  try {
    // Reject Non-Veg + Sambar via API
    const r1 = makeMockRes();
    await savePlatterCustomization(
      {
        params: { id: String(group._id) },
        body: {
          restaurantId: String(rest._id),
          memberPlatters: [
            {
              memberId: String(group.members[2]._id),
              memberName: 'NV1',
              mainItems: [{ menuItemId: String(byName('Chicken Kothu Parotta')._id), role: 'Main Dish', quantity: 1 }],
              sideItems: [{ menuItemId: String(byName('Sambar')._id), role: 'Side Dish', quantity: 1 }],
            },
          ],
          sharedExtras: [],
        },
      },
      r1,
      (e) => { throw e; }
    );
    assert.strictEqual(r1.statusCode, 400);
    console.log(`[PASS] Backend rejected Non-Veg + Sambar (400: "${r1.body.message}").`);

    // Reject sharedExtras via API
    const r2 = makeMockRes();
    await savePlatterCustomization(
      {
        params: { id: String(group._id) },
        body: {
          restaurantId: String(rest._id),
          memberPlatters: [],
          sharedExtras: [{ menuItemId: String(byName('Sambar')._id), role: 'Side Dish', quantity: 1 }],
        },
      },
      r2,
      (e) => { throw e; }
    );
    assert.strictEqual(r2.statusCode, 400);
    console.log(`[PASS] Backend rejected Common/Shared Sides (400: "${r2.body.message}").`);

    // Reject modification of confirmed order
    group.orderStatus = 'CONFIRMED';
    group.editStatus = 'LOCKED';
    const r3 = makeMockRes();
    await savePlatterCustomization(
      { params: { id: String(group._id) }, body: { restaurantId: String(rest._id), memberPlatters: [] } },
      r3,
      (e) => { throw e; }
    );
    assert.strictEqual(r3.statusCode, 409);
    assert.strictEqual(r3.body.message, ORDER_LOCKED_MESSAGE);
    console.log('[PASS] Backend rejected modification of confirmed order (409).');
  } finally {
    Group.findById = origG;
    Restaurant.findById = origR;
  }

  console.log('\nAll Strict Veg & Non-Veg Separation tests passed!');
}

runTests().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
