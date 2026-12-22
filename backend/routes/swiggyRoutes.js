const express = require('express');
const {
  getSwiggyMcpStatus,
  getSwiggyRestaurants,
  getSwiggyRestaurantMenu,
  importMcpRestaurantToDb,
  unsupportedOrderAction,
} = require('../controllers/swiggyController');

const router = express.Router();

router.get('/status', getSwiggyMcpStatus);
router.get('/restaurants', getSwiggyRestaurants);
router.get('/restaurants/:externalId/menu', getSwiggyRestaurantMenu);
router.post('/import-restaurant', importMcpRestaurantToDb);

// Explicitly reject unsupported checkout/order placement requests
router.post('/checkout', unsupportedOrderAction);
router.post('/order', unsupportedOrderAction);

module.exports = router;
