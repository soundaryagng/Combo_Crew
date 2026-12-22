const mongoose = require('mongoose');
const Restaurant = require('../models/Restaurant');
const { sendSuccess, sendError } = require('../middleware/errorMiddleware');
const {
  inspectSwiggyMcpCapabilities,
  discoverSwiggyRestaurants,
  fetchSwiggyMenu,
} = require('../services/swiggyMcpService');

/**
 * GET /api/swiggy/status
 * Inspect live Swiggy MCP availability, discovered tools, and unsupported features.
 * Never exposes SWIGGY_MCP_URL, tokens, or credentials.
 */
exports.getSwiggyMcpStatus = async (req, res, next) => {
  try {
    const status = await inspectSwiggyMcpCapabilities();
    return sendSuccess(
      res,
      200,
      status.available
        ? 'Swiggy MCP capabilities inspected'
        : 'Swiggy MCP is unavailable; fallback mode active',
      status
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/swiggy/restaurants
 * Attempt live restaurant discovery via Swiggy MCP.
 * Falls back cleanly to existing MongoDB sample/demo restaurants when MCP is unavailable.
 */
exports.getSwiggyRestaurants = async (req, res, next) => {
  try {
    const result = await discoverSwiggyRestaurants(req.query || {});

    if (result.mcpUsed) {
      return sendSuccess(res, 200, result.message, result.restaurants, {
        source: 'swiggy-mcp',
        isSimulated: false,
        mcpStatus: result.status,
      });
    }

    // Safe fallback to existing MongoDB demo/sample restaurants when connected
    let fallbackRestaurants = [];
    if (mongoose.connection.readyState === 1) {
      const dbDocs = await Restaurant.find({ isActive: true }).sort({ createdAt: -1 });
      fallbackRestaurants = dbDocs.map((doc) => {
        const obj = doc.toObject();
        obj.menu = (obj.menu || []).filter((item) => item.available === true);
        obj.isSimulated = true;
        obj.dataSource = 'simulated-database';
        return obj;
      });
    }

    return sendSuccess(
      res,
      200,
      'Swiggy MCP is unavailable. Returning clearly labelled simulated demo fallback status.',
      fallbackRestaurants,
      {
        source: 'fallback-simulated',
        isSimulated: true,
        fallbackActive: true,
        mcpStatus: result.status,
      }
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/swiggy/restaurants/:externalId/menu
 * Fetch live menu items from Swiggy MCP if supported.
 */
exports.getSwiggyRestaurantMenu = async (req, res, next) => {
  try {
    const { externalId } = req.params;
    const result = await fetchSwiggyMenu(externalId);

    if (!result.mcpUsed) {
      return sendError(
        res,
        503,
        result.message ||
          'Swiggy MCP menu retrieval is unavailable. Use ComboCrew simulated demo restaurants instead.',
        {
          fallbackActive: true,
          mcpStatus: result.status,
        }
      );
    }

    return sendSuccess(res, 200, result.message, result.menu, {
      source: 'swiggy-mcp',
      isSimulated: false,
      availableCount: result.menu.filter((m) => m.available).length,
      unavailableCount: result.menu.filter((m) => !m.available).length,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/swiggy/import-restaurant
 * Save an MCP-fetched restaurant (already mapped) into MongoDB Restaurant collection
 * so ComboCrew's recommendation engine and group orders can operate on it.
 */
exports.importMcpRestaurantToDb = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return sendError(
        res,
        503,
        'MongoDB is not connected. Cannot save MCP restaurant to database.'
      );
    }

    const { externalRestaurantId } = req.body || {};
    if (!externalRestaurantId) {
      return sendError(res, 400, 'externalRestaurantId is required.');
    }

    const discovery = await discoverSwiggyRestaurants({ id: externalRestaurantId });
    if (!discovery.mcpUsed) {
      return sendError(res, 503, discovery.message, { fallbackActive: true });
    }

    const match = discovery.restaurants.find(
      (r) => r.externalRestaurantId === String(externalRestaurantId)
    );
    if (!match) {
      return sendError(res, 404, 'Restaurant not found in Swiggy MCP results.');
    }

    const menuRes = await fetchSwiggyMenu(externalRestaurantId);
    const fullMenu = menuRes.mcpUsed ? menuRes.menu : match.menu;

    const saved = await Restaurant.create({
      restaurantName: match.restaurantName,
      description: match.description,
      location: match.location,
      cuisineTypes: match.cuisineTypes,
      isActive: match.isActive,
      menu: fullMenu,
    });

    return sendSuccess(
      res,
      201,
      'Swiggy MCP restaurant imported into MongoDB successfully',
      saved
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * Explicit guard blocking unsupported checkout / payment / real order placement.
 */
exports.unsupportedOrderAction = (req, res) => {
  return sendError(
    res,
    501,
    'Unsupported operation: Real Swiggy checkout, payment, split payment, and live order placement are not supported in this integration.',
    {
      supported: false,
      isSimulated: true,
    }
  );
};
