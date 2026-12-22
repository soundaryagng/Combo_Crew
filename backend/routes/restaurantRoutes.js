const express = require('express');
const { requireDatabase } = require('../middleware/errorMiddleware');
const {
  createRestaurant,
  getActiveRestaurants,
  getRestaurantById,
  getRestaurantMenu,
  updateRestaurant,
  addMenuItem,
  updateMenuItem,
  seedDemoData,
} = require('../controllers/restaurantController');
const { getCombosByRestaurant } = require('../controllers/comboController');

const router = express.Router();

// Require an active MongoDB connection for all restaurant endpoints
router.use(requireDatabase);

router.post('/seed-demo', seedDemoData);
router.route('/').post(createRestaurant).get(getActiveRestaurants);
router.route('/:id').get(getRestaurantById).put(updateRestaurant);
router.route('/:id/menu').get(getRestaurantMenu).post(addMenuItem);
router.route('/:id/menu/:itemId').put(updateMenuItem);
router.route('/:id/combos').get(getCombosByRestaurant);

module.exports = router;
