const assert = require('assert');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const Restaurant = require('./models/Restaurant');
const Combo = require('./models/Combo');
const Group = require('./models/Group');

dotenv.config();

async function expectValidationError(doc, label) {
  let failed = false;
  try {
    await doc.validate();
  } catch (err) {
    failed = true;
    console.log(`  [PASS] Rejected invalid (${label}): ${err.message}`);
  }
  if (!failed) {
    throw new Error(`Expected validation failure for "${label}", but it passed.`);
  }
}

async function runTests() {
  console.log('=== ComboCrew Stage 2.2: Mongoose Model & Safety Validation Tests ===\n');

  // 1. Valid Restaurant with multiple menu items
  const sampleRestaurant = new Restaurant({
    restaurantName: 'SpiceYard Kitchen (Sample)',
    description: 'Prototype campus kitchen with biryani, bowls, and rolls.',
    location: 'North Gate Campus Road',
    cuisineTypes: ['North Indian', 'Biryani', 'Rolls'],
    isActive: true,
    menu: [
      {
        itemName: 'Paneer Tikka Dum Biryani',
        description: 'Smoky paneer layered with saffron rice.',
        category: 'Biryani & Rice',
        dietaryType: 'Veg',
        price: 190,
        available: true,
        ingredients: ['Paneer', 'Basmati Rice', 'Cashew Paste', 'Spices'],
        allergens: ['Dairy', 'Tree Nuts'],
      },
      {
        itemName: 'Hyderabadi Chicken Dum Biryani',
        description: 'Spiced chicken dum biryani with raita.',
        category: 'Biryani & Rice',
        dietaryType: 'Non-Veg',
        price: 210,
        available: true,
        ingredients: ['Chicken', 'Basmati Rice', 'Yogurt', 'Spices'],
        allergens: ['Dairy'],
      },
      {
        itemName: 'Peanut Masala Bowl',
        description: 'Roasted peanut curry rice bowl.',
        category: 'North Indian Bowls',
        dietaryType: 'Vegan',
        price: 160,
        available: true,
        ingredients: ['Peanuts', 'Rice', 'Tomatoes'],
        allergens: ['Peanuts'],
      },
      {
        itemName: 'Seasonal Mango Lassi',
        description: 'Chilled mango yogurt drink.',
        category: 'Beverages & Sides',
        dietaryType: 'Veg',
        price: 70,
        available: false, // Marked unavailable
        ingredients: ['Mango', 'Yogurt'],
        allergens: ['Dairy'],
      },
    ],
  });

  await sampleRestaurant.validate();
  console.log('[PASS] Valid Restaurant with 4 menu items validated successfully.');

  // 2. Valid Combo referencing the Restaurant
  const sampleCombo = new Combo({
    comboName: 'Hostel Squad Mixed Saver',
    description: 'Balanced 6-student prototype combo from one kitchen.',
    restaurant: sampleRestaurant._id,
    groupSize: 6,
    comboType: 'Fixed',
    dietaryCategory: 'Mixed',
    items: [
      {
        menuItemId: sampleRestaurant.menu[0]._id,
        itemName: 'Paneer Tikka Dum Biryani',
        quantity: 2,
        unitPrice: 190,
        dietaryType: 'Veg',
      },
      {
        menuItemId: sampleRestaurant.menu[1]._id,
        itemName: 'Hyderabadi Chicken Dum Biryani',
        quantity: 4,
        unitPrice: 210,
        dietaryType: 'Non-Veg',
      },
    ],
  });

  await sampleCombo.validate();
  assert.strictEqual(sampleCombo.totalPrice, 1220);
  assert.strictEqual(sampleCombo.pricePerPerson, 203);
  console.log(
    `[PASS] Valid Combo validated (totalPrice=₹${sampleCombo.totalPrice}, pricePerPerson=₹${sampleCombo.pricePerPerson}).`
  );

  // 3. Valid Group with multiple embedded members
  const sampleGroup = new Group({
    groupName: 'Hostel Block-B Squad',
    groupCode: 'CREW6B',
    createdBy: 'Ananya',
    totalMembers: 6,
    totalBudget: 1200,
    selectedRestaurant: sampleRestaurant._id,
    selectedCombo: sampleCombo._id,
    estimatedTotal: 1220,
    status: 'Combo Selected',
    members: [
      {
        name: 'Ananya',
        dietaryPreference: 'Veg',
        preferredFoodCategories: ['Biryani & Rice'],
        individualBudget: 200,
        spicePreference: 'Medium',
        allergies: ['Peanuts'],
        excludedIngredients: ['Mushroom'],
      },
      {
        name: 'Rohan',
        dietaryPreference: 'Veg',
        preferredFoodCategories: ['North Indian Bowls'],
        individualBudget: 200,
        spicePreference: 'Mild',
      },
      {
        name: 'Kabir',
        dietaryPreference: 'Non-Veg',
        preferredFoodCategories: ['Biryani & Rice'],
        individualBudget: 210,
        spicePreference: 'Spicy',
      },
      {
        name: 'Vikram',
        dietaryPreference: 'Non-Veg',
        preferredFoodCategories: ['North Indian Bowls'],
        individualBudget: 210,
        spicePreference: 'Mild',
      },
      {
        name: 'Meera',
        dietaryPreference: 'Non-Veg',
        preferredFoodCategories: ['Biryani & Rice'],
        individualBudget: 190,
        spicePreference: 'Spicy',
      },
      {
        name: 'Arjun',
        dietaryPreference: 'Flexible',
        preferredFoodCategories: ['Biryani & Rice'],
        individualBudget: 190,
        spicePreference: 'Medium',
      },
    ],
  });

  await sampleGroup.validate();
  console.log(
    `[PASS] Valid Group "${sampleGroup.groupName}" with ${sampleGroup.members.length} members validated.`
  );

  // 4. Safety Checks (Availability, Dietary, Allergies, Excluded Ingredients)
  console.log('\n--- Testing Safety Helpers ---');
  const availableItems = sampleRestaurant.getAvailableMenuItems();
  assert.strictEqual(availableItems.length, 3, 'Unavailable item must be excluded');
  console.log('[PASS] Unavailable menu item excluded by getAvailableMenuItems().');

  const vegMember = sampleGroup.members[0]; // Ananya: Veg, Peanut allergy
  const nonVegCheck = sampleRestaurant.isItemSafeForMember(sampleRestaurant.menu[1], vegMember);
  assert.strictEqual(nonVegCheck.safe, false);
  console.log(`[PASS] Veg vs Non-Veg blocked: ${nonVegCheck.reasons[0]}`);

  const allergyCheck = sampleRestaurant.isItemSafeForMember(sampleRestaurant.menu[2], vegMember);
  assert.strictEqual(allergyCheck.safe, false);
  console.log(`[PASS] Vegan dish with Peanuts blocked for Peanut allergy: ${allergyCheck.reasons[0]}`);

  const unavailableCheck = sampleRestaurant.isItemSafeForMember(
    sampleRestaurant.menu[3],
    sampleGroup.members[1]
  );
  assert.strictEqual(unavailableCheck.safe, false);
  console.log(`[PASS] Unavailable dish blocked: ${unavailableCheck.reasons[0]}`);

  // 5. Invalid Data Rejection Tests
  console.log('\n--- Testing Invalid Data Rejection ---');

  await expectValidationError(
    new Restaurant({
      restaurantName: 'Bad Price Cafe',
      location: 'Main Road',
      cuisineTypes: ['Cafe'],
      menu: [
        {
          itemName: 'Negative Burger',
          category: 'Burgers',
          dietaryType: 'Veg',
          price: -50,
        },
      ],
    }),
    'negative menu item price'
  );

  await expectValidationError(
    new Restaurant({
      restaurantName: 'Invalid Diet Kitchen',
      location: 'Main Road',
      cuisineTypes: ['Cafe'],
      menu: [
        {
          itemName: 'Mystery Bowl',
          category: 'Bowls',
          dietaryType: 'Keto',
          price: 150,
        },
      ],
    }),
    'invalid menu dietaryType'
  );

  await expectValidationError(
    new Combo({
      comboName: 'Zero Qty Combo',
      restaurant: sampleRestaurant._id,
      groupSize: 2,
      dietaryCategory: 'Veg',
      items: [
        {
          itemName: 'Paneer Bowl',
          quantity: 0,
          unitPrice: -10,
          dietaryType: 'Veg',
        },
      ],
      totalPrice: -10,
      pricePerPerson: -5,
    }),
    'zero quantity & negative combo price'
  );

  await expectValidationError(
    new Group({
      groupName: 'Broken Squad',
      groupCode: 'BRK1',
      createdBy: 'Test',
      totalMembers: 2,
      totalBudget: -500,
      members: [
        {
          name: '',
          dietaryPreference: 'Pescatarian',
          individualBudget: -100,
        },
      ],
    }),
    'missing member name, invalid dietary enum, negative budgets'
  );

  await expectValidationError(
    new Group({
      groupName: 'Combo Without Restaurant',
      groupCode: 'NOREST1',
      createdBy: 'Test',
      totalMembers: 2,
      totalBudget: 400,
      selectedCombo: sampleCombo._id,
      members: [
        { name: 'A', dietaryPreference: 'Veg', individualBudget: 200 },
        { name: 'B', dietaryPreference: 'Veg', individualBudget: 200 },
      ],
    }),
    'selectedCombo without selectedRestaurant'
  );

  // 6. Attempt live MongoDB persistence test if MONGO_URI is configured
  console.log('\n--- Checking Live MongoDB Persistence ---');
  const dbResult = await connectDB();

  if (!dbResult.connected) {
    console.log(
      `[SKIPPED] Live MongoDB save test skipped because MongoDB is not connected (${dbResult.message}).`
    );
    console.log('Add a valid MONGO_URI in backend/.env to verify live MongoDB writes.');
    return;
  }

  let savedRest = null;
  let savedCombo = null;
  let savedGroup = null;
  let secondRest = null;
  let otherCombo = null;

  try {
    savedRest = await sampleRestaurant.save();
    savedCombo = await sampleCombo.save();
    savedGroup = await sampleGroup.save();
    console.log('[PASS] Saved Restaurant, Combo, and Group to live MongoDB.');

    // Verify cross-restaurant combo rejection
    secondRest = await Restaurant.create({
      restaurantName: 'Other Kitchen',
      location: 'South Gate',
      cuisineTypes: ['Pizza'],
      menu: [],
    });

    otherCombo = await Combo.create({
      comboName: 'Other Pizza Combo',
      restaurant: secondRest._id,
      groupSize: 2,
      dietaryCategory: 'Veg',
      items: [{ itemName: 'Margherita', quantity: 2, unitPrice: 180, dietaryType: 'Veg' }],
    });

    savedGroup.selectedCombo = otherCombo._id;
    let crossRejected = false;
    try {
      await savedGroup.save();
    } catch (err) {
      crossRejected = true;
      console.log(`[PASS] Cross-restaurant combo rejected: ${err.message}`);
    }
    assert.strictEqual(crossRejected, true, 'Cross-restaurant combo must be rejected');
  } finally {
    if (savedGroup) await Group.deleteOne({ _id: savedGroup._id });
    if (savedCombo) await Combo.deleteOne({ _id: savedCombo._id });
    if (otherCombo) await Combo.deleteOne({ _id: otherCombo._id });
    if (savedRest) await Restaurant.deleteOne({ _id: savedRest._id });
    if (secondRest) await Restaurant.deleteOne({ _id: secondRest._id });
    await mongoose.disconnect();
  }
}

runTests()
  .then(() => {
    console.log('\nAll executed validation checks passed.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('\n[FAIL]', err);
    process.exit(1);
  });
