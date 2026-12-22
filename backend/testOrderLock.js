const assert = require('assert');
const mongoose = require('mongoose');
const Restaurant = require('./models/Restaurant');
const Group = require('./models/Group');
const {
  ORDER_LOCKED_MESSAGE,
  isGroupOrderLocked,
  buildAuthoritativeConfirmedOrder,
  updateGroup,
  addGroupMember,
  removeGroupMember,
  replaceMemberDish,
  savePlatterCustomization,
  confirmGroupOrder,
  getConfirmedOrder,
} = require('./controllers/groupController');
const {
  generateCompleteGroupCombosFromDocs,
} = require('./services/completeGroupComboService');

function makeMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function buildFixtures() {
  const vegMealId = new mongoose.Types.ObjectId();
  const curdRiceId = new mongoose.Types.ObjectId();
  const chickenBiryaniId = new mongoose.Types.ObjectId();
  const raitaId = new mongoose.Types.ObjectId();
  const unavailableId = new mongoose.Types.ObjectId();

  const restaurant = new Restaurant({
    _id: new mongoose.Types.ObjectId(),
    restaurantName: 'Madurai Virundhu Kitchen (Sample)',
    location: 'East Gate',
    cuisineTypes: ['Tamil Nadu'],
    isActive: true,
    menu: [
      { _id: vegMealId, itemName: 'Tamil Nadu Veg Meals', category: 'Meals', itemRole: 'Main Dish', mealTypes: ['Lunch'], dietaryType: 'Veg', price: 130, available: true },
      { _id: curdRiceId, itemName: 'Curd Rice', category: 'Meals', itemRole: 'Main Dish', mealTypes: ['Lunch'], dietaryType: 'Veg', price: 75, available: true },
      { _id: chickenBiryaniId, itemName: 'Chicken Biryani', category: 'Biryani', itemRole: 'Main Dish', mealTypes: ['Lunch'], dietaryType: 'Non-Veg', price: 190, available: true },
      { _id: raitaId, itemName: 'Onion Raita', category: 'Side Dishes', itemRole: 'Side Dish', mealTypes: ['Lunch'], dietaryType: 'Veg', price: 25, available: true },
      { _id: unavailableId, itemName: 'Sold Out Dish', category: 'Meals', itemRole: 'Main Dish', mealTypes: ['Lunch'], dietaryType: 'Veg', price: 50, available: false },
    ],
  });

  const members = [
    { _id: new mongoose.Types.ObjectId(), name: 'Veg 1', dietaryPreference: 'Veg', individualBudget: 200 },
    { _id: new mongoose.Types.ObjectId(), name: 'Veg 2', dietaryPreference: 'Veg', individualBudget: 200 },
    { _id: new mongoose.Types.ObjectId(), name: 'NV 1', dietaryPreference: 'Non-Veg', individualBudget: 220 },
    { _id: new mongoose.Types.ObjectId(), name: 'NV 2', dietaryPreference: 'Non-Veg', individualBudget: 220 },
    { _id: new mongoose.Types.ObjectId(), name: 'NV 3', dietaryPreference: 'Non-Veg', individualBudget: 220 },
  ];

  const group = new Group({
    _id: new mongoose.Types.ObjectId(),
    groupName: 'CSE Foodies',
    groupCode: 'CR9999',
    createdBy: 'Veg 1',
    totalMembers: 5,
    totalBudget: 1000,
    mealType: 'Lunch',
    budgetLevel: 'Medium',
    selectedRestaurant: restaurant._id,
    members,
    status: 'Combo Selected',
    orderStatus: 'EDITABLE',
    editStatus: 'OPEN',
  });

  return { restaurant, group, ids: { vegMealId, curdRiceId, chickenBiryaniId, raitaId, unavailableId } };
}

async function runTests() {
  console.log('=== ComboCrew Order Confirmation & Lock Tests ===\n');

  const { restaurant, group, ids } = buildFixtures();
  const comboRes = generateCompleteGroupCombosFromDocs({
    restaurant,
    vegCount: 2,
    nonVegCount: 3,
    mealType: 'Lunch',
    budgetLevel: 'Medium',
    totalBudget: 1000,
    members: group.members,
  });
  assert(comboRes.combos.length > 0, 'Should build complete group combo');
  const combo = comboRes.combos[0];

  // Test 1: Editable before confirmation
  assert.strictEqual(isGroupOrderLocked(group), false, 'Fresh group must be editable');
  console.log('[PASS] Test 1: Group order is EDITABLE/OPEN before confirmation.');

  // Test 2: Authoritative backend calculation ignores tampered frontend prices
  const tamperedPlatters = combo.memberPlatters.map((p) => ({
    ...p,
    mainItems: p.mainItems.map((i) => ({ ...i, unitPrice: 1, subtotal: 1 })),
    sideItems: p.sideItems.map((i) => ({ ...i, unitPrice: 1, subtotal: 1 })),
    extraItems: [],
  }));
  // Also add 1 Onion Raita (₹25) directly to a Veg member's platter (no shared extras allowed!)
  const vegPlatterIdx = tamperedPlatters.findIndex((p) => p.dietaryPreference === 'Veg');
  tamperedPlatters[vegPlatterIdx].extraItems = [
    { menuItemId: String(ids.raitaId), role: 'Side Dish', quantity: 1, unitPrice: 1, isAdded: true },
  ];
  const built = buildAuthoritativeConfirmedOrder({
    group,
    restaurant,
    memberPlatters: tamperedPlatters,
    sharedExtras: [],
    mealType: 'Lunch',
    selectedCompleteCombo: { id: combo.id, comboName: combo.comboName },
  });
  assert.strictEqual(built.ok, true);
  const expectedTotal = Math.round((combo.totalPrice + 25) * 100) / 100;
  assert.strictEqual(built.confirmedOrder.finalTotal, expectedTotal, 'Backend must ignore tampered ₹1 prices and use real menu total');
  assert.strictEqual(built.confirmedOrder.vegCount, 2);
  assert.strictEqual(built.confirmedOrder.nonVegCount, 3);
  assert.strictEqual(built.confirmedOrder.totalMembers, 5);
  assert(built.confirmedOrder.orderId.startsWith('CC-'), 'Order ID must be generated');
  assert(built.confirmedOrder.confirmedAt instanceof Date, 'Confirmation timestamp must be stored');
  console.log(`[PASS] Test 2: Authoritative backend total computed ₹${built.confirmedOrder.finalTotal} (tampered ₹1 ignored), Order ID ${built.confirmedOrder.orderId}.`);

  // Test 3: Failure cases keep order unlocked/editable (e.g., unavailable item or Veg->Non-Veg violation)
  const badPlatters = JSON.parse(JSON.stringify(combo.memberPlatters));
  badPlatters[0].mainItems[0].menuItemId = String(ids.unavailableId);
  const failRes = buildAuthoritativeConfirmedOrder({
    group,
    restaurant,
    memberPlatters: badPlatters,
    sharedExtras: [],
  });
  assert.strictEqual(failRes.ok, false);
  assert.strictEqual(isGroupOrderLocked(group), false, 'Failed confirmation must NOT lock the order');
  console.log(`[PASS] Test 3: Failed confirmation rejected ("${failRes.message}") and order stayed editable.`);

  // Test 4: Veg member cannot confirm with a Non-Veg dish
  const dietViolation = JSON.parse(JSON.stringify(combo.memberPlatters));
  dietViolation[0].mainItems[0].menuItemId = String(ids.chickenBiryaniId);
  const dietFail = buildAuthoritativeConfirmedOrder({
    group,
    restaurant,
    memberPlatters: dietViolation,
  });
  assert.strictEqual(dietFail.ok, false);
  console.log(`[PASS] Test 4: Dietary safety enforced on confirm ("${dietFail.message}").`);

  // Test 5: Controller-level backend lock verification across ALL mutation endpoints + repeated confirm
  // Stub Group.findById and Restaurant.findById cleanly without requiring a live Mongo daemon
  const origGroupFindById = Group.findById;
  const origFindOneAndUpdate = Group.findOneAndUpdate;
  const origRestFindById = Restaurant.findById;

  let persistedGroup = group;
  Group.findById = async (id) => (String(id) === String(persistedGroup._id) ? persistedGroup : null);
  Restaurant.findById = async (id) => (String(id) === String(restaurant._id) ? restaurant : null);
  Group.findOneAndUpdate = async (filter, update) => {
    if (persistedGroup.orderStatus === 'CONFIRMED' || persistedGroup.editStatus === 'LOCKED') {
      return null; // Simulate MongoDB atomic guard rejecting second concurrent request
    }
    const $set = update.$set || {};
    persistedGroup.status = $set.status;
    persistedGroup.orderStatus = $set.orderStatus;
    persistedGroup.editStatus = $set.editStatus;
    persistedGroup.confirmedOrder = $set.confirmedOrder;
    persistedGroup.estimatedTotal = $set.estimatedTotal;
    return persistedGroup;
  };

  try {
    // 5a. Confirm succeeds first time (and simulate double click concurrent calls!)
    const reqConfirm = {
      params: { id: String(persistedGroup._id) },
      body: {
        restaurantId: String(restaurant._id),
        mealType: 'Lunch',
        selectedCompleteCombo: { id: combo.id, comboName: combo.comboName },
        memberPlatters: combo.memberPlatters,
        sharedExtras: [],
      },
    };
    const res1 = makeMockRes();
    const res2 = makeMockRes();
    await Promise.all([
      confirmGroupOrder(reqConfirm, res1, (e) => { throw e; }),
      confirmGroupOrder(reqConfirm, res2, (e) => { throw e; }),
    ]);
    const statuses = [res1.statusCode, res2.statusCode].sort();
    assert.deepStrictEqual(statuses, [200, 409], `Expected one 200 and one 409 on concurrent confirm, got ${statuses}`);
    assert.strictEqual(persistedGroup.orderStatus, 'CONFIRMED');
    assert.strictEqual(persistedGroup.editStatus, 'LOCKED');
    console.log('[PASS] Test 5: Concurrent double-click confirm -> one 200 CONFIRMED/LOCKED, second 409 rejected.');

    // 5b. Repeated confirm request rejected
    const resRepeat = makeMockRes();
    await confirmGroupOrder(reqConfirm, resRepeat, (e) => { throw e; });
    assert.strictEqual(resRepeat.statusCode, 409);
    assert.strictEqual(resRepeat.body.message, ORDER_LOCKED_MESSAGE);
    console.log('[PASS] Test 6: Repeated confirmation rejected with exact lock message.');

    // 5c. Every mutation endpoint rejects confirmed order with 409 + ORDER_LOCKED_MESSAGE
    const mutationNames = [
      'updateGroup',
      'addGroupMember',
      'removeGroupMember',
      'replaceMemberDish',
      'savePlatterCustomization',
    ];

    for (const name of mutationNames) {
      const mockRes = makeMockRes();
      const handlerMap = {
        updateGroup: () => updateGroup({ params: { id: String(persistedGroup._id) }, body: { groupName: 'Hacked' } }, mockRes, (e) => { throw e; }),
        addGroupMember: () => addGroupMember({ params: { id: String(persistedGroup._id) }, body: { name: 'Intruder', dietaryPreference: 'Veg', individualBudget: 100 } }, mockRes, (e) => { throw e; }),
        removeGroupMember: () => removeGroupMember({ params: { id: String(persistedGroup._id), memberId: String(persistedGroup.members[0]._id) } }, mockRes, (e) => { throw e; }),
        replaceMemberDish: () => replaceMemberDish({ params: { id: String(persistedGroup._id) }, body: { memberId: String(persistedGroup.members[0]._id), menuItemId: String(ids.curdRiceId) } }, mockRes, (e) => { throw e; }),
        savePlatterCustomization: () => savePlatterCustomization({ params: { id: String(persistedGroup._id) }, body: { restaurantId: String(restaurant._id), memberPlatters: [] } }, mockRes, (e) => { throw e; }),
      };
      await handlerMap[name]();
      assert.strictEqual(mockRes.statusCode, 409, `${name} must return 409 on locked order`);
      assert.strictEqual(mockRes.body.message, ORDER_LOCKED_MESSAGE, `${name} must return exact lock error message`);
    }
    console.log('[PASS] Test 7: All 5 mutation endpoints rejected confirmed order with 409 & exact message.');

    // 5d. GET /order returns persisted locked snapshot
    const getRes = makeMockRes();
    await getConfirmedOrder({ params: { id: String(persistedGroup._id) } }, getRes, (e) => { throw e; });
    assert.strictEqual(getRes.statusCode, 200);
    assert.strictEqual(getRes.body.orderStatus, 'CONFIRMED');
    assert.strictEqual(getRes.body.editStatus, 'LOCKED');
    assert.strictEqual(getRes.body.data.orderId, persistedGroup.confirmedOrder.orderId);
    console.log('[PASS] Test 8: GET /api/groups/:id/order returns locked confirmed order snapshot.');
  } finally {
    Group.findById = origGroupFindById;
    Group.findOneAndUpdate = origFindOneAndUpdate;
    Restaurant.findById = origRestFindById;
  }

  console.log('\nAll Order Confirmation & Lock tests passed!');
}

runTests().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
