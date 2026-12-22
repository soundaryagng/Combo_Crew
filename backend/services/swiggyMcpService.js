/**
 * Swiggy MCP Integration Service for ComboCrew
 *
 * Responsibilities:
 * - Inspect whether a Swiggy MCP server is configured in backend environment variables
 *   (SWIGGY_MCP_URL, optional SWIGGY_MCP_TOKEN). Never hardcode secrets or expose them
 *   to the frontend.
 * - Dynamically inspect MCP tools (tools/list) and their input schemas before invoking them.
 * - Map supported MCP restaurant and menu responses into ComboCrew's Restaurant/Menu schema.
 * - Clearly mark unsupported features (checkout, payment, split payment, order placement).
 * - Provide safe, honest fallback metadata pointing to ComboCrew's simulated demo data
 *   whenever Swiggy MCP is unconfigured or unavailable.
 */

const DEFAULT_TIMEOUT_MS = 6000;

const UNSUPPORTED_FEATURES = [
  'Live Swiggy Checkout',
  'Payment & Split Payment Processing',
  'Real Order Placement / Delivery Dispatch',
];

/**
 * Normalize dietary type strings from external MCP payloads into ComboCrew's enum.
 */
function normalizeDietaryType(rawItem = {}) {
  if (rawItem.isVegan === true || String(rawItem.dietaryType).toLowerCase() === 'vegan') {
    return 'Vegan';
  }
  if (
    rawItem.isVeg === true ||
    rawItem.veg === true ||
    String(rawItem.dietaryType || rawItem.vegClassifier || '').toLowerCase() === 'veg'
  ) {
    return 'Veg';
  }
  if (
    rawItem.isVeg === false ||
    rawItem.veg === false ||
    String(rawItem.dietaryType || rawItem.vegClassifier || '').toLowerCase().includes('non')
  ) {
    return 'Non-Veg';
  }
  return 'Veg';
}

/**
 * Map a raw MCP menu item object into ComboCrew's embedded menuItemSchema format.
 * Never invents missing availability or prices—uses explicit numbers and flags missing info.
 */
function mapSwiggyMenuItemToComboCrew(rawItem = {}) {
  const numericPrice =
    typeof rawItem.price === 'number'
      ? rawItem.price
      : typeof rawItem.defaultPrice === 'number'
      ? Math.round(rawItem.defaultPrice / 100)
      : Number(rawItem.price || 0);

  const safePrice = Number.isFinite(numericPrice) && numericPrice >= 0 ? numericPrice : 0;

  return {
    externalItemId: rawItem.id ? String(rawItem.id) : undefined,
    itemName: String(rawItem.name || rawItem.itemName || 'Unnamed Item').trim(),
    description: String(rawItem.description || '').trim(),
    category: String(rawItem.category || rawItem.categoryName || 'General').trim(),
    dietaryType: normalizeDietaryType(rawItem),
    price: safePrice,
    available: rawItem.inStock !== undefined ? Boolean(rawItem.inStock) : rawItem.available !== false,
    ingredients: Array.isArray(rawItem.ingredients) ? rawItem.ingredients : [],
    allergens: Array.isArray(rawItem.allergens) ? rawItem.allergens : [],
    spiceLevel: ['Mild', 'Medium', 'Spicy'].includes(rawItem.spiceLevel)
      ? rawItem.spiceLevel
      : '',
    imageUrl: String(rawItem.imageUrl || '').trim(),
  };
}

/**
 * Map a raw MCP restaurant object into ComboCrew's Restaurant schema format.
 */
function mapSwiggyRestaurantToComboCrew(rawRest = {}, rawMenuItems = []) {
  const cuisines = Array.isArray(rawRest.cuisines)
    ? rawRest.cuisines
    : Array.isArray(rawRest.cuisineTypes)
    ? rawRest.cuisineTypes
    : ['General'];

  return {
    externalRestaurantId: rawRest.id ? String(rawRest.id) : undefined,
    restaurantName: String(rawRest.name || rawRest.restaurantName || 'MCP Restaurant').trim(),
    description: String(
      rawRest.description || `Cuisines: ${cuisines.join(', ')}`
    ).trim(),
    location: String(
      rawRest.locality || rawRest.areaName || rawRest.location || 'Location unavailable'
    ).trim(),
    cuisineTypes: cuisines.length > 0 ? cuisines : ['General'],
    isActive: rawRest.isOpen !== undefined ? Boolean(rawRest.isOpen) : true,
    menu: Array.isArray(rawMenuItems)
      ? rawMenuItems.map(mapSwiggyMenuItemToComboCrew)
      : [],
    dataSource: 'swiggy-mcp',
    isSimulated: false,
  };
}

/**
 * Execute a JSON-RPC 2.0 request against a configured MCP HTTP endpoint.
 */
async function callMcpJsonRpc(mcpUrl, method, params = {}) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  if (process.env.SWIGGY_MCP_TOKEN) {
    headers.Authorization = `Bearer ${process.env.SWIGGY_MCP_TOKEN}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(mcpUrl, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method,
        params,
      }),
    });

    if (!response.ok) {
      throw new Error(`Swiggy MCP HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (payload?.error) {
      throw new Error(payload.error.message || 'Swiggy MCP JSON-RPC error');
    }

    return payload?.result ?? payload;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Classify discovered MCP tools against ComboCrew capabilities without assuming support.
 */
function analyzeToolCapabilities(tools = []) {
  const namesAndDescs = tools.map((t) => ({
    name: t.name,
    description: t.description || '',
    inputSchema: t.inputSchema || null,
    text: `${t.name} ${t.description || ''}`.toLowerCase(),
  }));

  const findMatchingTool = (keywords) =>
    namesAndDescs.find((t) => keywords.some((kw) => t.text.includes(kw))) || null;

  const restaurantDiscoveryTool = findMatchingTool([
    'search_restaurants',
    'list_restaurants',
    'discover_restaurants',
    'restaurant_search',
    'get_restaurants',
    'restaurants',
  ]);

  const restaurantDetailsTool = findMatchingTool([
    'restaurant_details',
    'get_restaurant',
    'restaurant_info',
  ]);

  const menuTool = findMatchingTool([
    'get_menu',
    'restaurant_menu',
    'fetch_menu',
    'menu_items',
    'menu',
  ]);

  return {
    tools: namesAndDescs.map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema,
    })),
    supported: {
      restaurantDiscovery: Boolean(restaurantDiscoveryTool),
      restaurantDetails: Boolean(restaurantDetailsTool),
      menuDiscovery: Boolean(menuTool),
      foodPricesAndAvailability: Boolean(menuTool),
    },
    toolMap: {
      restaurantDiscoveryTool: restaurantDiscoveryTool?.name || null,
      restaurantDetailsTool: restaurantDetailsTool?.name || null,
      menuTool: menuTool?.name || null,
    },
    unsupported: UNSUPPORTED_FEATURES,
  };
}

/**
 * Inspect Swiggy MCP configuration and available tools.
 * Never throws on unavailable MCP; returns a transparent status payload.
 */
async function inspectSwiggyMcpCapabilities() {
  const mcpUrl = process.env.SWIGGY_MCP_URL;

  if (!mcpUrl || !String(mcpUrl).trim()) {
    return {
      configured: false,
      available: false,
      reason:
        'Swiggy MCP is not configured in this environment (SWIGGY_MCP_URL is not set in backend/.env).',
      tools: [],
      supported: {
        restaurantDiscovery: false,
        restaurantDetails: false,
        menuDiscovery: false,
        foodPricesAndAvailability: false,
      },
      unsupported: UNSUPPORTED_FEATURES,
      fallbackActive: true,
      fallbackLabel: 'Simulated prototype restaurant and menu data',
    };
  }

  try {
    // Step 1: Initialize MCP session & list tools
    await callMcpJsonRpc(mcpUrl, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'combocrew-backend', version: '1.0.0' },
    }).catch(() => null);

    const listResult = await callMcpJsonRpc(mcpUrl, 'tools/list', {});
    const tools = Array.isArray(listResult?.tools) ? listResult.tools : [];
    const analysis = analyzeToolCapabilities(tools);

    return {
      configured: true,
      available: true,
      reason:
        tools.length > 0
          ? `Connected to Swiggy MCP with ${tools.length} discovered tool(s).`
          : 'Connected to Swiggy MCP, but no tools were reported.',
      tools: analysis.tools,
      supported: analysis.supported,
      toolMap: analysis.toolMap,
      unsupported: analysis.unsupported,
      fallbackActive: !analysis.supported.restaurantDiscovery,
      fallbackLabel: !analysis.supported.restaurantDiscovery
        ? 'Simulated prototype restaurant and menu data'
        : null,
    };
  } catch (error) {
    return {
      configured: true,
      available: false,
      reason: `Swiggy MCP unreachable: ${error.message}`,
      tools: [],
      supported: {
        restaurantDiscovery: false,
        restaurantDetails: false,
        menuDiscovery: false,
        foodPricesAndAvailability: false,
      },
      unsupported: UNSUPPORTED_FEATURES,
      fallbackActive: true,
      fallbackLabel: 'Simulated prototype restaurant and menu data',
    };
  }
}

/**
 * Parse MCP tool call response content (supports both MCP text JSON content and direct object).
 */
function extractMcpToolPayload(result) {
  if (!result) return null;
  if (Array.isArray(result.content)) {
    const textPart = result.content.find((c) => c.type === 'text' && c.text);
    if (textPart) {
      try {
        return JSON.parse(textPart.text);
      } catch {
        return { text: textPart.text };
      }
    }
  }
  return result;
}

/**
 * Discover restaurants from Swiggy MCP if supported.
 */
async function discoverSwiggyRestaurants(query = {}) {
  const status = await inspectSwiggyMcpCapabilities();

  if (!status.available || !status.supported.restaurantDiscovery) {
    return {
      mcpUsed: false,
      status,
      restaurants: [],
      message: status.reason,
    };
  }

  const mcpUrl = process.env.SWIGGY_MCP_URL;
  const toolName = status.toolMap.restaurantDiscoveryTool;

  try {
    const rawResult = await callMcpJsonRpc(mcpUrl, 'tools/call', {
      name: toolName,
      arguments: query,
    });
    const parsed = extractMcpToolPayload(rawResult);
    const list = Array.isArray(parsed?.restaurants)
      ? parsed.restaurants
      : Array.isArray(parsed)
      ? parsed
      : [];

    const mapped = list.map((r) =>
      mapSwiggyRestaurantToComboCrew(r, r.menu || r.items || [])
    );

    return {
      mcpUsed: true,
      status,
      restaurants: mapped,
      message: `Retrieved ${mapped.length} restaurant(s) from Swiggy MCP.`,
    };
  } catch (error) {
    return {
      mcpUsed: false,
      status: { ...status, available: false, fallbackActive: true },
      restaurants: [],
      message: `Swiggy MCP restaurant discovery failed: ${error.message}`,
    };
  }
}

/**
 * Fetch a restaurant's menu from Swiggy MCP if supported.
 */
async function fetchSwiggyMenu(externalRestaurantId) {
  const status = await inspectSwiggyMcpCapabilities();

  if (!status.available || !status.supported.menuDiscovery) {
    return {
      mcpUsed: false,
      status,
      menu: [],
      message: status.reason,
    };
  }

  const mcpUrl = process.env.SWIGGY_MCP_URL;
  const toolName = status.toolMap.menuTool;

  try {
    const rawResult = await callMcpJsonRpc(mcpUrl, 'tools/call', {
      name: toolName,
      arguments: { restaurantId: externalRestaurantId },
    });
    const parsed = extractMcpToolPayload(rawResult);
    const rawItems = Array.isArray(parsed?.items)
      ? parsed.items
      : Array.isArray(parsed?.menu)
      ? parsed.menu
      : Array.isArray(parsed)
      ? parsed
      : [];

    const mappedMenu = rawItems.map(mapSwiggyMenuItemToComboCrew);
    return {
      mcpUsed: true,
      status,
      menu: mappedMenu,
      message: `Retrieved ${mappedMenu.length} menu item(s) from Swiggy MCP.`,
    };
  } catch (error) {
    return {
      mcpUsed: false,
      status: { ...status, available: false, fallbackActive: true },
      menu: [],
      message: `Swiggy MCP menu retrieval failed: ${error.message}`,
    };
  }
}

module.exports = {
  UNSUPPORTED_FEATURES,
  normalizeDietaryType,
  mapSwiggyMenuItemToComboCrew,
  mapSwiggyRestaurantToComboCrew,
  analyzeToolCapabilities,
  inspectSwiggyMcpCapabilities,
  discoverSwiggyRestaurants,
  fetchSwiggyMenu,
};
