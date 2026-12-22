const Restaurant = require('../models/Restaurant');
const Combo = require('../models/Combo');
const { sendSuccess, sendError } = require('../middleware/errorMiddleware');
const { isValidObjectId } = require('../middleware/validation');
const { classifyDietaryStatus } = require('../utils/dietaryRules');

/**
 * Helper to return a plain restaurant object with only available menu items exposed.
 */
function sanitizeRestaurantWithAvailableMenu(restaurantDoc) {
  const obj = restaurantDoc.toObject();
  obj.menu = (obj.menu || []).filter((item) => item.available === true);
  return obj;
}

/**
 * POST /api/restaurants
 * Add a new restaurant and its initial menu items.
 */
exports.createRestaurant = async (req, res, next) => {
  try {
    const {
      restaurantName,
      description,
      location,
      cuisineTypes,
      isActive = true,
      menu = [],
    } = req.body;

    if (!restaurantName || !location) {
      return sendError(res, 400, 'restaurantName and location are required.');
    }

    if (!Array.isArray(menu)) {
      return sendError(res, 400, 'menu must be an array.');
    }

    for (let i = 0; i < menu.length; i += 1) {
      const item = menu[i];
      if (typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price < 0) {
        return sendError(
          res,
          400,
          `Menu item "${item.itemName || i + 1}" must have a valid non-negative price.`
        );
      }
    }

    const restaurant = await Restaurant.create({
      restaurantName,
      description,
      location,
      cuisineTypes,
      isActive,
      menu,
    });

    return sendSuccess(
      res,
      201,
      'Restaurant created successfully',
      sanitizeRestaurantWithAvailableMenu(restaurant)
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/restaurants
 * Retrieve all active restaurants with only available menu items exposed.
 */
exports.getActiveRestaurants = async (req, res, next) => {
  try {
    const restaurants = await Restaurant.find({ isActive: true }).sort({
      createdAt: -1,
    });

    const sanitized = restaurants.map(sanitizeRestaurantWithAvailableMenu);

    return sendSuccess(
      res,
      200,
      'Active restaurants retrieved successfully',
      sanitized,
      { count: sanitized.length }
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/restaurants/:id
 * Retrieve restaurant details and available menu items.
 */
exports.getRestaurantById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid restaurant ID format.');
    }

    const restaurant = await Restaurant.findById(id);
    if (!restaurant) {
      return sendError(res, 404, 'Restaurant not found');
    }

    return sendSuccess(
      res,
      200,
      'Restaurant retrieved successfully',
      sanitizeRestaurantWithAvailableMenu(restaurant)
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/restaurants/:id/menu
 * Retrieve only available menu items for a restaurant (optional ?dietaryType=Veg filter).
 * If ?includeUnavailable=true is passed, unavailable items are returned separately in
 * `unavailableItems` for display-only disabled UI badges (never in selectable `data`).
 */
exports.getRestaurantMenu = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { dietaryType, includeUnavailable } = req.query;

    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid restaurant ID format.');
    }

    const restaurant = await Restaurant.findById(id);
    if (!restaurant) {
      return sendError(res, 404, 'Restaurant not found');
    }

    if (!restaurant.isActive) {
      return sendError(res, 400, 'Restaurant is currently inactive.');
    }

    let availableMenu = restaurant.getAvailableMenuItems();
    let unavailableItems = (restaurant.menu || []).filter(
      (item) => item.available !== true
    );

    if (dietaryType) {
      const target = String(dietaryType).trim().toLowerCase();
      if (target === 'veg' || target === 'vegetarian' || target === 'vegan') {
        availableMenu = availableMenu.filter((item) => classifyDietaryStatus(item) === 'Veg');
        unavailableItems = unavailableItems.filter((item) => classifyDietaryStatus(item) === 'Veg');
      } else if (target === 'non-veg' || target === 'nonveg') {
        availableMenu = availableMenu.filter((item) => classifyDietaryStatus(item) === 'Non-Veg');
        unavailableItems = unavailableItems.filter((item) => classifyDietaryStatus(item) === 'Non-Veg');
      } else {
        availableMenu = [];
        unavailableItems = [];
      }
    } else {
      // Never expose unverified/UNKNOWN dietary items in selectable menu responses
      availableMenu = availableMenu.filter((item) => classifyDietaryStatus(item) !== 'UNKNOWN');
    }

    const extra = {
      restaurantId: restaurant._id,
      restaurantName: restaurant.restaurantName,
      count: availableMenu.length,
    };

    if (includeUnavailable === 'true') {
      extra.unavailableItems = unavailableItems;
    }

    return sendSuccess(
      res,
      200,
      'Available menu items retrieved successfully',
      availableMenu,
      extra
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/restaurants/:id
 * Update restaurant profile information.
 */
exports.updateRestaurant = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid restaurant ID format.');
    }

    const restaurant = await Restaurant.findById(id);
    if (!restaurant) {
      return sendError(res, 404, 'Restaurant not found');
    }

    const { restaurantName, description, location, cuisineTypes, isActive } = req.body;

    if (restaurantName !== undefined) restaurant.restaurantName = restaurantName;
    if (description !== undefined) restaurant.description = description;
    if (location !== undefined) restaurant.location = location;
    if (cuisineTypes !== undefined) restaurant.cuisineTypes = cuisineTypes;
    if (isActive !== undefined) restaurant.isActive = isActive;

    const updated = await restaurant.save();
    return sendSuccess(
      res,
      200,
      'Restaurant updated successfully',
      sanitizeRestaurantWithAvailableMenu(updated)
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/restaurants/:id/menu
 * Add a new menu item to a restaurant.
 */
exports.addMenuItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendError(res, 400, 'Invalid restaurant ID format.');
    }

    const restaurant = await Restaurant.findById(id);
    if (!restaurant) {
      return sendError(res, 404, 'Restaurant not found');
    }

    const item = req.body;
    if (typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price < 0) {
      return sendError(res, 400, 'Menu item price must be a non-negative number.');
    }

    restaurant.menu.push(item);
    const updated = await restaurant.save();
    const addedItem = updated.menu[updated.menu.length - 1];

    return sendSuccess(res, 201, 'Menu item added successfully', addedItem, {
      restaurantId: updated._id,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/restaurants/:id/menu/:itemId
 * Update an existing menu item on a restaurant.
 */
exports.updateMenuItem = async (req, res, next) => {
  try {
    const { id, itemId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(itemId)) {
      return sendError(res, 400, 'Invalid restaurant ID or menu item ID format.');
    }

    const restaurant = await Restaurant.findById(id);
    if (!restaurant) {
      return sendError(res, 404, 'Restaurant not found');
    }

    const menuItem = restaurant.menu.id(itemId);
    if (!menuItem) {
      return sendError(res, 404, 'Menu item not found');
    }

    const allowedFields = [
      'itemName',
      'description',
      'category',
      'dietaryType',
      'price',
      'available',
      'ingredients',
      'allergens',
      'imageUrl',
    ];

    if (
      req.body.price !== undefined &&
      (typeof req.body.price !== 'number' ||
        !Number.isFinite(req.body.price) ||
        req.body.price < 0)
    ) {
      return sendError(res, 400, 'Menu item price must be a non-negative number.');
    }

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        menuItem[field] = req.body[field];
      }
    });

    await restaurant.save();

    return sendSuccess(res, 200, 'Menu item updated successfully', menuItem);
  } catch (error) {
    return next(error);
  }
};

const TAMIL_NADU_SAMPLE_RESTAURANTS = [
  {
    restaurantName: 'Madurai Virundhu Kitchen (Sample)',
    description:
      'Sample Tamil Nadu kitchen: Morning tiffin, banana leaf meals, Seeraga Samba biryanis, flaky parotta & salna.',
    location: '0.6 km from East Gate (Sample)',
    cuisineTypes: ['Tamil Nadu', 'South Indian', 'Biryani & Rice', 'Tiffin'],
    isActive: true,
    menu: [
      // Breakfast Mains
      {
        itemName: 'Idli',
        description: '3 soft steamed rice cakes served hot.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Veg',
        price: 45,
        available: true,
        ingredients: ['Rice', 'Urad Dal'],
        allergens: [],
        spiceLevel: 'Mild',
        imageUrl: '/images/dishes/idli.jpg',
      },
      {
        itemName: 'Plain Dosa',
        description: 'Golden crisp fermented rice-lentil crepe.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Veg',
        price: 60,
        available: true,
        ingredients: ['Rice', 'Urad Dal', 'Oil'],
        allergens: [],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Masala Dosa',
        description: 'Crispy dosa stuffed with spiced potato masala.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Veg',
        price: 85,
        available: true,
        ingredients: ['Rice', 'Urad Dal', 'Potato', 'Onion', 'Curry Leaves'],
        allergens: [],
        spiceLevel: 'Medium',
        imageUrl: '/images/dishes/masala-dosa.jpg',
      },
      {
        itemName: 'Ghee Dosa',
        description: 'Thin crispy roast drizzled with pure cow ghee.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Veg',
        price: 95,
        available: true,
        ingredients: ['Rice', 'Urad Dal', 'Ghee'],
        allergens: ['Dairy'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Onion Dosa',
        description: 'Thick roast topped with chopped shallots & green chillies.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Veg',
        price: 80,
        available: true,
        ingredients: ['Rice', 'Urad Dal', 'Onion', 'Green Chilli'],
        allergens: [],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Rava Dosa',
        description: 'Lacy crisp semolina dosa with cumin and black pepper.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Veg',
        price: 90,
        available: true,
        ingredients: ['Semolina', 'Rice Flour', 'Pepper', 'Cumin'],
        allergens: ['Gluten'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Podi Dosa',
        description: 'Roast dosa dusted generously with spicy idli milagai podi & sesame oil.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Veg',
        price: 90,
        available: true,
        ingredients: ['Rice', 'Urad Dal', 'Lentil Podi', 'Sesame Oil'],
        allergens: ['Sesame'],
        spiceLevel: 'Spicy',
        imageUrl: '',
      },
      {
        itemName: 'Ven Pongal',
        description: 'Comforting ghee-tempered rice & moong dal with cashews and pepper.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast'],
        dietaryType: 'Veg',
        price: 75,
        available: true,
        ingredients: ['Rice', 'Moong Dal', 'Ghee', 'Cashew', 'Black Pepper'],
        allergens: ['Dairy', 'Tree Nuts'],
        spiceLevel: 'Mild',
        imageUrl: '/images/dishes/pongal.jpg',
      },
      {
        itemName: 'Poori',
        description: '2 puffed wheat pooris served with warm potato masala.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast'],
        dietaryType: 'Veg',
        price: 70,
        available: true,
        ingredients: ['Wheat Flour', 'Potato', 'Oil'],
        allergens: ['Gluten'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Egg Dosa',
        description: 'Crisp dosa layered with spiced egg, cracked pepper and coriander.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Non-Veg',
        price: 95,
        available: true,
        ingredients: ['Rice', 'Urad Dal', 'Egg', 'Black Pepper', 'Onion'],
        allergens: ['Egg'],
        spiceLevel: 'Medium',
        imageUrl: '/images/dishes/egg-dosa.jpg',
      },
      {
        itemName: 'Omelette',
        description: 'Fluffy South Indian masala omelette with shallots & chillies.',
        category: 'Tiffin & Breakfast',
        itemRole: 'Main Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Non-Veg',
        price: 55,
        available: true,
        ingredients: ['Egg', 'Onion', 'Green Chilli', 'Pepper'],
        allergens: ['Egg'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      // Lunch Mains
      {
        itemName: 'Tamil Nadu Veg Meals',
        description: 'Traditional full meal with steamed rice, sambar, rasam, poriyal, kootu, curd & appalam.',
        category: 'Meals & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Veg',
        price: 130,
        available: true,
        ingredients: ['Rice', 'Toor Dal', 'Vegetables', 'Curd', 'Tamarind'],
        allergens: ['Dairy'],
        spiceLevel: 'Medium',
        imageUrl: '/images/dishes/veg-meals.jpg',
      },
      {
        itemName: 'Sambar Rice',
        description: 'Hearty bisi bele / sambar sadam cooked with vegetables & ghee.',
        category: 'Meals & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Veg',
        price: 90,
        available: true,
        ingredients: ['Rice', 'Toor Dal', 'Vegetables', 'Ghee', 'Tamarind'],
        allergens: ['Dairy'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Curd Rice',
        description: 'Chilled tempered curd rice with mustard, ginger & pomegranate.',
        category: 'Meals & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Veg',
        price: 75,
        available: true,
        ingredients: ['Rice', 'Curd', 'Milk', 'Mustard', 'Curry Leaves'],
        allergens: ['Dairy'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Lemon Rice',
        description: 'Tangy elumichai sadam tempered with peanuts and curry leaves.',
        category: 'Meals & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Veg',
        price: 75,
        available: true,
        ingredients: ['Rice', 'Lemon', 'Peanuts', 'Turmeric', 'Curry Leaves'],
        allergens: ['Peanuts'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Veg Biryani',
        description: 'Fragrant Seeraga Samba vegetable dum biryani with whole spices.',
        category: 'Biryani & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Veg',
        price: 140,
        available: true,
        ingredients: ['Seeraga Samba Rice', 'Mixed Vegetables', 'Mint', 'Ghee'],
        allergens: ['Dairy'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Mushroom Biryani',
        description: 'Spiced button mushroom Seeraga Samba biryani.',
        category: 'Biryani & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Veg',
        price: 155,
        available: true,
        ingredients: ['Seeraga Samba Rice', 'Mushroom', 'Mint', 'Spices'],
        allergens: [],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Chicken Biryani',
        description: 'Authentic Tamil Nadu Seeraga Samba chicken dum biryani.',
        category: 'Biryani & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Non-Veg',
        price: 190,
        available: true,
        ingredients: ['Chicken', 'Seeraga Samba Rice', 'Curd', 'Mint', 'Spices'],
        allergens: ['Dairy'],
        spiceLevel: 'Spicy',
        imageUrl: '/images/dishes/chicken-biryani.jpg',
      },
      {
        itemName: 'Mutton Biryani',
        description: 'Slow-cooked tender mutton Seeraga Samba biryani.',
        category: 'Biryani & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Non-Veg',
        price: 250,
        available: true,
        ingredients: ['Mutton', 'Seeraga Samba Rice', 'Curd', 'Ghee', 'Spices'],
        allergens: ['Dairy'],
        spiceLevel: 'Spicy',
        imageUrl: '',
      },
      {
        itemName: 'Egg Biryani',
        description: 'Aromatic Seeraga Samba biryani served with 2 spiced boiled eggs.',
        category: 'Biryani & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Non-Veg',
        price: 145,
        available: true,
        ingredients: ['Egg', 'Seeraga Samba Rice', 'Mint', 'Spices'],
        allergens: ['Egg'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Fish Curry Meals',
        description: 'Steamed rice meal served with tangy Chettinad fish kuzhambu & poriyal.',
        category: 'Meals & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Non-Veg',
        price: 185,
        available: true,
        ingredients: ['Fish', 'Rice', 'Tamarind', 'Shallots', 'Spices'],
        allergens: ['Fish'],
        spiceLevel: 'Spicy',
        imageUrl: '',
      },
      // Dinner Mains
      {
        itemName: 'Parotta',
        description: '2 flaky layered Madurai-style parottas.',
        category: 'Parotta & Breads',
        itemRole: 'Main Dish',
        mealTypes: ['Dinner', 'Lunch'],
        dietaryType: 'Veg',
        price: 60,
        available: true,
        ingredients: ['Maida', 'Oil', 'Salt'],
        allergens: ['Gluten'],
        spiceLevel: 'Mild',
        imageUrl: '/images/dishes/parotta.jpg',
      },
      {
        itemName: 'Chapati',
        description: '2 soft whole-wheat tawa chapatis.',
        category: 'Parotta & Breads',
        itemRole: 'Main Dish',
        mealTypes: ['Dinner', 'Breakfast'],
        dietaryType: 'Veg',
        price: 55,
        available: true,
        ingredients: ['Wheat Flour', 'Water'],
        allergens: ['Gluten'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Veg Kothu Parotta',
        description: 'Minced parotta tossed on tawa with spiced veggies, curry leaves & kurma.',
        category: 'Parotta & Breads',
        itemRole: 'Main Dish',
        mealTypes: ['Dinner'],
        dietaryType: 'Veg',
        price: 120,
        available: true,
        ingredients: ['Maida', 'Carrot', 'Beans', 'Onion', 'Spices'],
        allergens: ['Gluten'],
        spiceLevel: 'Spicy',
        imageUrl: '',
      },
      {
        itemName: 'Chicken Kothu Parotta',
        description: 'Signature Madurai minced parotta stir-fried with shredded chicken & salna.',
        category: 'Parotta & Breads',
        itemRole: 'Main Dish',
        mealTypes: ['Dinner'],
        dietaryType: 'Non-Veg',
        price: 170,
        available: true,
        ingredients: ['Maida', 'Chicken', 'Egg', 'Onion', 'Spices'],
        allergens: ['Gluten', 'Egg'],
        spiceLevel: 'Spicy',
        imageUrl: '/images/dishes/kothu-parotta.jpg',
      },
      {
        itemName: 'Egg Kothu Parotta',
        description: 'Tawa-minced flaky parotta tossed with double egg, onion & pepper.',
        category: 'Parotta & Breads',
        itemRole: 'Main Dish',
        mealTypes: ['Dinner', 'Breakfast'],
        dietaryType: 'Non-Veg',
        price: 135,
        available: true,
        ingredients: ['Maida', 'Egg', 'Onion', 'Curry Leaves'],
        allergens: ['Gluten', 'Egg'],
        spiceLevel: 'Spicy',
        imageUrl: '',
      },
      {
        itemName: 'Chicken Fried Rice',
        description: 'Street-style spicy wok-tossed rice with tender chicken strips.',
        category: 'Biryani & Rice',
        itemRole: 'Main Dish',
        mealTypes: ['Dinner', 'Lunch'],
        dietaryType: 'Non-Veg',
        price: 155,
        available: true,
        ingredients: ['Rice', 'Chicken', 'Egg', 'Soy Sauce', 'Pepper'],
        allergens: ['Egg', 'Soy'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      // Side Dishes
      {
        itemName: 'Sambar',
        description: 'Traditional arachuvitta lentil sambar with drumsticks & shallots.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Breakfast', 'Lunch', 'Dinner'],
        dietaryType: 'Vegan',
        price: 25,
        available: true,
        ingredients: ['Toor Dal', 'Tamarind', 'Vegetables', 'Curry Leaves'],
        allergens: [],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Coconut Chutney',
        description: 'Fresh ground coconut & roasted gram chutney with mustard tempering.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Vegan',
        price: 20,
        available: true,
        ingredients: ['Coconut', 'Roasted Gram', 'Green Chilli'],
        allergens: [],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Medu Vada',
        description: 'Crispy golden urad dal lentil donut (1 pc).',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Vegan',
        price: 25,
        available: true,
        ingredients: ['Urad Dal', 'Pepper', 'Curry Leaves', 'Oil'],
        allergens: [],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Kalakki',
        description: 'Silky semi-cooked spiced egg tossed in salna gravy.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Breakfast', 'Dinner'],
        dietaryType: 'Non-Veg',
        price: 35,
        available: true,
        ingredients: ['Egg', 'Salna', 'Black Pepper'],
        allergens: ['Egg'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Poriyal',
        description: 'Stir-fried beans & carrot tossed with fresh grated coconut.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Vegan',
        price: 30,
        available: true,
        ingredients: ['Beans', 'Carrot', 'Coconut', 'Mustard'],
        allergens: [],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Kootu',
        description: 'Comforting bottle-gourd & moong dal stew with coconut.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Vegan',
        price: 35,
        available: true,
        ingredients: ['Moong Dal', 'Vegetables', 'Coconut', 'Cumin'],
        allergens: [],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Appalam',
        description: 'Crisp fried black-gram papad (2 pcs).',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Vegan',
        price: 15,
        available: true,
        ingredients: ['Urad Dal Flour', 'Oil'],
        allergens: [],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Curd',
        description: 'Thick chilled homemade cup curd.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Veg',
        price: 20,
        available: true,
        ingredients: ['Milk', 'Curd Culture'],
        allergens: ['Dairy'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Mango Pickle',
        description: 'Tangy Tamil Nadu style cut mango thokku.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Lunch'],
        dietaryType: 'Vegan',
        price: 15,
        available: true,
        ingredients: ['Raw Mango', 'Sesame Oil', 'Red Chilli', 'Fenugreek'],
        allergens: ['Sesame'],
        spiceLevel: 'Spicy',
        imageUrl: '',
      },
      {
        itemName: 'Onion Raita',
        description: 'Cool yogurt mixed with sliced onions, cucumber & green chillies.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Veg',
        price: 25,
        available: true,
        ingredients: ['Curd', 'Onion', 'Coriander'],
        allergens: ['Dairy'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Brinjal Curry',
        description: 'Tangy Ennai Kathirikai / biryani brinjal gravy.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Vegan',
        price: 40,
        available: true,
        ingredients: ['Brinjal', 'Tamarind', 'Peanuts', 'Sesame'],
        allergens: ['Peanuts', 'Sesame'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Boiled Egg',
        description: 'Classic boiled egg finished with pepper & salt (1 pc).',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Breakfast', 'Lunch', 'Dinner'],
        dietaryType: 'Non-Veg',
        price: 20,
        available: true,
        ingredients: ['Egg', 'Black Pepper'],
        allergens: ['Egg'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Veg Kurma',
        description: 'Rich coconut-cashew vegetable kurma ideal for parotta & chapati.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Dinner', 'Breakfast', 'Lunch'],
        dietaryType: 'Vegan',
        price: 45,
        available: true,
        ingredients: ['Mixed Vegetables', 'Coconut', 'Cashew', 'Fennel'],
        allergens: ['Tree Nuts'],
        spiceLevel: 'Medium',
        imageUrl: '',
      },
      {
        itemName: 'Salna',
        description: 'Authentic spiced Madurai empty salna gravy.',
        category: 'Side Dishes',
        itemRole: 'Side Dish',
        mealTypes: ['Dinner', 'Lunch'],
        dietaryType: 'Vegan',
        price: 35,
        available: true,
        ingredients: ['Coconut', 'Tomato', 'Onion', 'Spices'],
        allergens: [],
        spiceLevel: 'Spicy',
        imageUrl: '',
      },
      // Drinks
      {
        itemName: 'Filter Coffee',
        description: 'Frothy Kumbakonam degree filter coffee.',
        category: 'Drinks',
        itemRole: 'Drink',
        mealTypes: ['Breakfast', 'Dinner', 'Lunch'],
        dietaryType: 'Veg',
        price: 30,
        available: true,
        ingredients: ['Milk', 'Coffee Decoction', 'Sugar'],
        allergens: ['Dairy'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Buttermilk',
        description: 'Chilled spiced neermor with curry leaves & ginger.',
        category: 'Drinks',
        itemRole: 'Drink',
        mealTypes: ['Lunch', 'Dinner', 'Breakfast'],
        dietaryType: 'Veg',
        price: 25,
        available: true,
        ingredients: ['Curd', 'Water', 'Ginger', 'Curry Leaves'],
        allergens: ['Dairy'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Fresh Lime Juice',
        description: 'Refreshing sweet-salt fresh lime cooler.',
        category: 'Drinks',
        itemRole: 'Drink',
        mealTypes: ['Lunch', 'Dinner', 'Breakfast'],
        dietaryType: 'Vegan',
        price: 30,
        available: true,
        ingredients: ['Lemon', 'Sugar', 'Water', 'Salt'],
        allergens: [],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Rose Milk',
        description: 'Chilled Madurai-style rose milk.',
        category: 'Drinks',
        itemRole: 'Drink',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Veg',
        price: 40,
        available: true,
        ingredients: ['Milk', 'Rose Syrup', 'Sugar'],
        allergens: ['Dairy'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      // Desserts
      {
        itemName: 'Payasam',
        description: 'Warm semiya-sago payasam with roasted cashews & cardamom.',
        category: 'Desserts',
        itemRole: 'Dessert',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Veg',
        price: 45,
        available: true,
        ingredients: ['Milk', 'Vermicelli', 'Sugar', 'Cashew', 'Cardamom'],
        allergens: ['Dairy', 'Gluten', 'Tree Nuts'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
      {
        itemName: 'Gulab Jamun',
        description: '2 soft syrup-soaked khoya gulab jamuns.',
        category: 'Desserts',
        itemRole: 'Dessert',
        mealTypes: ['Lunch', 'Dinner'],
        dietaryType: 'Veg',
        price: 50,
        available: true,
        ingredients: ['Khoya', 'Milk', 'Sugar', 'Cardamom'],
        allergens: ['Dairy', 'Gluten'],
        spiceLevel: 'Mild',
        imageUrl: '',
      },
    ],
  },
];

/**
 * POST /api/restaurants/seed-demo
 * Development-only helper to populate MongoDB with clearly labelled sample restaurants
 * and sample combos when the database has no restaurant data yet.
 * Pass ?includeTamilNadu=true to idempotently add Tamil Nadu sample menu without touching existing data.
 */
exports.seedDemoData = async (req, res, next) => {
  try {
    const includeTamilNadu = req.query.includeTamilNadu === 'true';
    const existingCount = await Restaurant.countDocuments();
    if (existingCount > 0) {
      if (includeTamilNadu) {
        for (const tnRest of TAMIL_NADU_SAMPLE_RESTAURANTS) {
          const exists = await Restaurant.findOne({ restaurantName: tnRest.restaurantName });
          if (!exists) {
            await Restaurant.create(tnRest);
          }
        }
      }
      const active = await Restaurant.find({ isActive: true }).sort({ createdAt: -1 });
      return sendSuccess(
        res,
        200,
        includeTamilNadu
          ? 'Tamil Nadu sample restaurant ensured without modifying existing records.'
          : 'Sample restaurants already exist in database.',
        active.map(sanitizeRestaurantWithAvailableMenu),
        { seeded: includeTamilNadu }
      );
    }

    const createdRestaurants = await Restaurant.insertMany([
      {
        restaurantName: 'SpiceYard Kitchen (Sample)',
        description:
          'Prototype sample kitchen: Saffron biryanis, North Indian bowls & tandoor rolls.',
        location: '0.8 km from North Gate (Sample)',
        cuisineTypes: ['Biryani & Rice', 'North Indian Bowls', 'Wraps & Rolls'],
        isActive: true,
        menu: [
          {
            itemName: 'Paneer Tikka Dum Biryani',
            description: 'Smoky charcoal paneer layered with saffron basmati rice and mint raita.',
            category: 'Biryani & Rice',
            dietaryType: 'Veg',
            price: 190,
            available: true,
            ingredients: ['Paneer', 'Basmati Rice', 'Yogurt', 'Mint', 'Spices'],
            allergens: ['Dairy'],
            imageUrl: '/images/combo-biryani.jpg',
          },
          {
            itemName: 'Dal Makhani & Jeera Rice Bowl',
            description: 'Slow-simmered black lentils over aromatic cumin rice.',
            category: 'North Indian Bowls',
            dietaryType: 'Veg',
            price: 165,
            available: true,
            ingredients: ['Black Lentils', 'Cream', 'Butter', 'Basmati Rice'],
            allergens: ['Dairy'],
            imageUrl: '/images/combo-biryani.jpg',
          },
          {
            itemName: 'Chilli Paneer Rice Box',
            description: 'Crispy cottage cheese tossed in garlic-chilli glaze with veg fried rice.',
            category: 'Momos & Asian',
            dietaryType: 'Veg',
            price: 175,
            available: true,
            ingredients: ['Paneer', 'Soy Sauce', 'Rice', 'Bell Peppers'],
            allergens: ['Dairy', 'Soy'],
            imageUrl: '/images/combo-bowls.jpg',
          },
          {
            itemName: 'Achari Paneer Kathi Roll',
            description: 'Flaky paratha stuffed with pickled paneer cubes and mint chutney.',
            category: 'Wraps & Rolls',
            dietaryType: 'Veg',
            price: 145,
            available: true,
            ingredients: ['Wheat Flour', 'Paneer', 'Pickled Spices'],
            allergens: ['Gluten', 'Dairy'],
            imageUrl: '/images/combo-burgers.jpg',
          },
          {
            itemName: 'Hyderabadi Chicken Dum Biryani',
            description: 'Tender marinated chicken cooked in traditional dum spices with raita.',
            category: 'Biryani & Rice',
            dietaryType: 'Non-Veg',
            price: 210,
            available: true,
            ingredients: ['Chicken', 'Basmati Rice', 'Yogurt', 'Saffron'],
            allergens: ['Dairy'],
            imageUrl: '/images/combo-biryani.jpg',
          },
          {
            itemName: 'Butter Chicken & Garlic Naan Bowl',
            description: 'Velvety tomato-butter chicken gravy with mini garlic naan & jeera rice.',
            category: 'North Indian Bowls',
            dietaryType: 'Non-Veg',
            price: 215,
            available: true,
            ingredients: ['Chicken', 'Tomato', 'Butter', 'Cream', 'Wheat Flour'],
            allergens: ['Dairy', 'Gluten'],
            imageUrl: '/images/combo-biryani.jpg',
          },
          {
            itemName: 'Spicy Chicken Tikka Roll',
            description: 'Charred chicken tikka wrapped in crisp lachha paratha.',
            category: 'Wraps & Rolls',
            dietaryType: 'Non-Veg',
            price: 175,
            available: true,
            ingredients: ['Chicken', 'Wheat Flour', 'Mayonnaise'],
            allergens: ['Gluten', 'Egg'],
            imageUrl: '/images/combo-burgers.jpg',
          },
          {
            itemName: 'Seasonal Mango Lassi (Unavailable Sample)',
            description: 'Temporarily sold out seasonal beverage.',
            category: 'Beverages & Sides',
            dietaryType: 'Veg',
            price: 70,
            available: false,
            ingredients: ['Mango', 'Yogurt'],
            allergens: ['Dairy'],
            imageUrl: '/images/combo-biryani.jpg',
          },
        ],
      },
      {
        restaurantName: 'Campus Bowl Co. (Sample)',
        description: 'Prototype sample kitchen: Asian bowls, momos & fusion rice boxes.',
        location: '1.1 km from Hostel Circle (Sample)',
        cuisineTypes: ['Momos & Asian', 'Biryani & Rice'],
        isActive: true,
        menu: [
          {
            itemName: 'Crispy Chilli Paneer & Hakka Bowl',
            description: 'Wok-tossed noodles topped with crunchy chilli paneer.',
            category: 'Momos & Asian',
            dietaryType: 'Veg',
            price: 185,
            available: true,
            ingredients: ['Noodles', 'Paneer', 'Soy Sauce'],
            allergens: ['Gluten', 'Dairy', 'Soy'],
            imageUrl: '/images/combo-bowls.jpg',
          },
          {
            itemName: 'Veg Schezwan Momos & Fried Rice',
            description: 'Pan-tossed Schezwan veggie momos with burnt-garlic rice.',
            category: 'Momos & Asian',
            dietaryType: 'Vegan',
            price: 170,
            available: true,
            ingredients: ['Wheat Flour', 'Cabbage', 'Carrot', 'Rice', 'Chilli Oil'],
            allergens: ['Gluten', 'Soy'],
            imageUrl: '/images/combo-bowls.jpg',
          },
          {
            itemName: 'Peri-Peri Chicken Teriyaki Bowl',
            description: 'Grilled peri-peri chicken strips over seasoned rice & spicy mayo.',
            category: 'Momos & Asian',
            dietaryType: 'Non-Veg',
            price: 205,
            available: true,
            ingredients: ['Chicken', 'Rice', 'Soy Glaze', 'Sesame'],
            allergens: ['Soy', 'Sesame'],
            imageUrl: '/images/combo-bowls.jpg',
          },
          {
            itemName: 'Kurkure Chicken Momos & Noodle Box',
            description: 'Crunchy golden chicken momos paired with chilli garlic noodles.',
            category: 'Momos & Asian',
            dietaryType: 'Non-Veg',
            price: 215,
            available: true,
            ingredients: ['Chicken', 'Wheat Flour', 'Noodles'],
            allergens: ['Gluten', 'Soy'],
            imageUrl: '/images/combo-bowls.jpg',
          },
          {
            itemName: 'Matcha Boba Cooler (Unavailable Sample)',
            description: 'Currently out of stock.',
            category: 'Beverages & Sides',
            dietaryType: 'Vegan',
            price: 110,
            available: false,
            ingredients: ['Matcha', 'Oat Milk'],
            allergens: [],
            imageUrl: '/images/combo-bowls.jpg',
          },
        ],
      },
      {
        restaurantName: 'Roll & Crunch Bistro (Sample)',
        description: 'Prototype sample kitchen: Smash burgers, wraps & loaded fries.',
        location: '0.5 km from Main Quad (Sample)',
        cuisineTypes: ['Burgers & Fries', 'Wraps & Rolls'],
        isActive: true,
        menu: [
          {
            itemName: 'Crispy Paneer Melt Burger & Fries',
            description: 'Panko-crusted paneer patty, cheddar slice & salted fries.',
            category: 'Burgers & Fries',
            dietaryType: 'Veg',
            price: 185,
            available: true,
            ingredients: ['Paneer', 'Burger Bun', 'Cheddar Cheese', 'Potato'],
            allergens: ['Gluten', 'Dairy'],
            imageUrl: '/images/combo-burgers.jpg',
          },
          {
            itemName: 'Falafel & Hummus Loaded Wrap',
            description: 'Warm tortilla packed with herb falafel and creamy hummus.',
            category: 'Wraps & Rolls',
            dietaryType: 'Vegan',
            price: 165,
            available: true,
            ingredients: ['Chickpeas', 'Tahini', 'Tortilla'],
            allergens: ['Gluten', 'Sesame'],
            imageUrl: '/images/combo-burgers.jpg',
          },
          {
            itemName: 'Smoky BBQ Chicken Grill Wrap',
            description: 'Flame-grilled chicken strips with smoky barbecue glaze.',
            category: 'Wraps & Rolls',
            dietaryType: 'Non-Veg',
            price: 190,
            available: true,
            ingredients: ['Chicken', 'Tortilla', 'BBQ Sauce'],
            allergens: ['Gluten'],
            imageUrl: '/images/combo-burgers.jpg',
          },
          {
            itemName: 'Nashville Hot Chicken Burger & Fries',
            description: 'Crispy fried chicken thigh with seasoned fries.',
            category: 'Burgers & Fries',
            dietaryType: 'Non-Veg',
            price: 215,
            available: true,
            ingredients: ['Chicken', 'Burger Bun', 'Buttermilk', 'Potato'],
            allergens: ['Gluten', 'Dairy'],
            imageUrl: '/images/combo-burgers.jpg',
          },
        ],
      },
      ...TAMIL_NADU_SAMPLE_RESTAURANTS,
    ]);

    const [spiceYard, campusBowl, rollCrunch] = createdRestaurants;

    await Combo.insertMany([
      {
        comboName: 'Hostel Squad Mixed Biryani Feast (Sample)',
        description:
          'Balanced 6-student mixed Veg & Non-Veg biryani & bowl combo under ₹1,200.',
        restaurant: spiceYard._id,
        groupSize: 6,
        comboType: 'Fixed',
        dietaryCategory: 'Mixed',
        items: [
          {
            menuItemId: spiceYard.menu[0]._id,
            itemName: spiceYard.menu[0].itemName,
            quantity: 1,
            unitPrice: spiceYard.menu[0].price,
            dietaryType: spiceYard.menu[0].dietaryType,
          },
          {
            menuItemId: spiceYard.menu[1]._id,
            itemName: spiceYard.menu[1].itemName,
            quantity: 1,
            unitPrice: spiceYard.menu[1].price,
            dietaryType: spiceYard.menu[1].dietaryType,
          },
          {
            menuItemId: spiceYard.menu[2]._id,
            itemName: spiceYard.menu[2].itemName,
            quantity: 1,
            unitPrice: spiceYard.menu[2].price,
            dietaryType: spiceYard.menu[2].dietaryType,
          },
          {
            menuItemId: spiceYard.menu[4]._id,
            itemName: spiceYard.menu[4].itemName,
            quantity: 1,
            unitPrice: spiceYard.menu[4].price,
            dietaryType: spiceYard.menu[4].dietaryType,
          },
          {
            menuItemId: spiceYard.menu[5]._id,
            itemName: spiceYard.menu[5].itemName,
            quantity: 1,
            unitPrice: spiceYard.menu[5].price,
            dietaryType: spiceYard.menu[5].dietaryType,
          },
          {
            menuItemId: spiceYard.menu[6]._id,
            itemName: spiceYard.menu[6].itemName,
            quantity: 1,
            unitPrice: spiceYard.menu[6].price,
            dietaryType: spiceYard.menu[6].dietaryType,
          },
        ],
        totalPrice: 1130,
        pricePerPerson: 188,
      },
      {
        comboName: 'Pure Veg Campus Saver (Sample)',
        description: '100% Vegetarian biryanis, bowls & rolls from SpiceYard Kitchen.',
        restaurant: spiceYard._id,
        groupSize: 6,
        comboType: 'Fixed',
        dietaryCategory: 'Veg',
        items: [
          {
            menuItemId: spiceYard.menu[0]._id,
            itemName: spiceYard.menu[0].itemName,
            quantity: 2,
            unitPrice: spiceYard.menu[0].price,
            dietaryType: spiceYard.menu[0].dietaryType,
          },
          {
            menuItemId: spiceYard.menu[1]._id,
            itemName: spiceYard.menu[1].itemName,
            quantity: 2,
            unitPrice: spiceYard.menu[1].price,
            dietaryType: spiceYard.menu[1].dietaryType,
          },
          {
            menuItemId: spiceYard.menu[2]._id,
            itemName: spiceYard.menu[2].itemName,
            quantity: 1,
            unitPrice: spiceYard.menu[2].price,
            dietaryType: spiceYard.menu[2].dietaryType,
          },
          {
            menuItemId: spiceYard.menu[3]._id,
            itemName: spiceYard.menu[3].itemName,
            quantity: 1,
            unitPrice: spiceYard.menu[3].price,
            dietaryType: spiceYard.menu[3].dietaryType,
          },
        ],
        totalPrice: 1030,
        pricePerPerson: 172,
      },
      {
        comboName: 'Wok & Momo Squad Mix (Sample)',
        description: 'Asian rice bowls and momos for 6 students from Campus Bowl Co.',
        restaurant: campusBowl._id,
        groupSize: 6,
        comboType: 'Fixed',
        dietaryCategory: 'Mixed',
        items: [
          {
            menuItemId: campusBowl.menu[0]._id,
            itemName: campusBowl.menu[0].itemName,
            quantity: 2,
            unitPrice: campusBowl.menu[0].price,
            dietaryType: campusBowl.menu[0].dietaryType,
          },
          {
            menuItemId: campusBowl.menu[1]._id,
            itemName: campusBowl.menu[1].itemName,
            quantity: 1,
            unitPrice: campusBowl.menu[1].price,
            dietaryType: campusBowl.menu[1].dietaryType,
          },
          {
            menuItemId: campusBowl.menu[2]._id,
            itemName: campusBowl.menu[2].itemName,
            quantity: 2,
            unitPrice: campusBowl.menu[2].price,
            dietaryType: campusBowl.menu[2].dietaryType,
          },
          {
            menuItemId: campusBowl.menu[3]._id,
            itemName: campusBowl.menu[3].itemName,
            quantity: 1,
            unitPrice: campusBowl.menu[3].price,
            dietaryType: campusBowl.menu[3].dietaryType,
          },
        ],
        totalPrice: 1165,
        pricePerPerson: 194,
      },
      {
        comboName: 'Friends Burger & Wrap Box (Sample)',
        description: 'Handheld burgers and wraps for 4 students from Roll & Crunch Bistro.',
        restaurant: rollCrunch._id,
        groupSize: 4,
        comboType: 'Fixed',
        dietaryCategory: 'Mixed',
        items: [
          {
            menuItemId: rollCrunch.menu[0]._id,
            itemName: rollCrunch.menu[0].itemName,
            quantity: 1,
            unitPrice: rollCrunch.menu[0].price,
            dietaryType: rollCrunch.menu[0].dietaryType,
          },
          {
            menuItemId: rollCrunch.menu[1]._id,
            itemName: rollCrunch.menu[1].itemName,
            quantity: 1,
            unitPrice: rollCrunch.menu[1].price,
            dietaryType: rollCrunch.menu[1].dietaryType,
          },
          {
            menuItemId: rollCrunch.menu[2]._id,
            itemName: rollCrunch.menu[2].itemName,
            quantity: 1,
            unitPrice: rollCrunch.menu[2].price,
            dietaryType: rollCrunch.menu[2].dietaryType,
          },
          {
            menuItemId: rollCrunch.menu[3]._id,
            itemName: rollCrunch.menu[3].itemName,
            quantity: 1,
            unitPrice: rollCrunch.menu[3].price,
            dietaryType: rollCrunch.menu[3].dietaryType,
          },
        ],
        totalPrice: 755,
        pricePerPerson: 189,
      },
    ]);

    return sendSuccess(
      res,
      201,
      'Sample restaurants and combos seeded for development.',
      createdRestaurants.map(sanitizeRestaurantWithAvailableMenu),
      { seeded: true, count: createdRestaurants.length }
    );
  } catch (error) {
    return next(error);
  }
};
