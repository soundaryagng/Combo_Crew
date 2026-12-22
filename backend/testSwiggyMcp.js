const assert = require('assert');
const http = require('http');
const mongoose = require('mongoose');
const Restaurant = require('./models/Restaurant');
const Group = require('./models/Group');
const {
  inspectSwiggyMcpCapabilities,
  discoverSwiggyRestaurants,
  fetchSwiggyMenu,
} = require('./services/swiggyMcpService');
const {
  generateRecommendationsFromDocs,
} = require('./services/comboRecommendationService');

async function runSwiggyMcpTests() {
  console.log('=== ComboCrew Stage 2.6: Swiggy MCP Integration & Fallback Tests ===\n');

  const originalUrl = process.env.SWIGGY_MCP_URL;

  // 1. Test unconfigured environment -> graceful fallback
  delete process.env.SWIGGY_MCP_URL;
  const unconfigured = await inspectSwiggyMcpCapabilities();
  assert.strictEqual(unconfigured.configured, false);
  assert.strictEqual(unconfigured.available, false);
  assert.strictEqual(unconfigured.fallbackActive, true);
  assert(unconfigured.unsupported.includes('Live Swiggy Checkout'));
  console.log('[PASS] Test 1: Unconfigured MCP reports unavailable and activates simulated fallback.');

  // 2. Test unreachable MCP endpoint -> error handling without crashing
  process.env.SWIGGY_MCP_URL = 'http://127.0.0.1:59999/mcp';
  const unreachable = await discoverSwiggyRestaurants({ query: 'biryani' });
  assert.strictEqual(unreachable.mcpUsed, false);
  assert.strictEqual(unreachable.status.available, false);
  assert.strictEqual(unreachable.status.fallbackActive, true);
  console.log(`[PASS] Test 2: Unreachable MCP handled gracefully (${unreachable.message}).`);

  // 3. Spin up a local test-only MCP JSON-RPC server to verify tool discovery, mapping, and recommendation compatibility
  const mockMcpServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      const rpc = JSON.parse(body || '{}');
      res.setHeader('Content-Type', 'application/json');

      if (rpc.method === 'initialize') {
        res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { protocolVersion: '2024-11-05' } }));
        return;
      }

      if (rpc.method === 'tools/list') {
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: rpc.id,
            result: {
              tools: [
                {
                  name: 'search_restaurants',
                  description: 'Discover nearby restaurants',
                  inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
                },
                {
                  name: 'get_menu',
                  description: 'Fetch restaurant menu items, prices, and availability',
                  inputSchema: { type: 'object', properties: { restaurantId: { type: 'string' } } },
                },
              ],
            },
          })
        );
        return;
      }

      if (rpc.method === 'tools/call') {
        if (rpc.params?.name === 'search_restaurants') {
          res.end(
            JSON.stringify({
              jsonrpc: '2.0',
              id: rpc.id,
              result: {
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify({
                      restaurants: [
                        {
                          id: 'mcp-rest-101',
                          name: 'MCP Test Biryani House',
                          locality: 'Koramangala',
                          cuisines: ['Biryani & Rice', 'North Indian Bowls'],
                          isOpen: true,
                        },
                      ],
                    }),
                  },
                ],
              },
            })
          );
          return;
        }

        if (rpc.params?.name === 'get_menu') {
          res.end(
            JSON.stringify({
              jsonrpc: '2.0',
              id: rpc.id,
              result: {
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify({
                      items: [
                        {
                          id: 'm-1',
                          name: 'Paneer Dum Biryani',
                          category: 'Biryani & Rice',
                          isVeg: true,
                          price: 185,
                          inStock: true,
                          ingredients: ['Paneer', 'Basmati Rice'],
                          allergens: ['Dairy'],
                        },
                        {
                          id: 'm-2',
                          name: 'Chicken Dum Biryani',
                          category: 'Biryani & Rice',
                          isVeg: false,
                          price: 210,
                          inStock: true,
                          ingredients: ['Chicken', 'Basmati Rice'],
                          allergens: [],
                        },
                        {
                          id: 'm-3',
                          name: 'Sold Out Drink',
                          category: 'Beverages',
                          isVeg: true,
                          price: 60,
                          inStock: false,
                        },
                      ],
                    }),
                  },
                ],
              },
            })
          );
          return;
        }
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, error: { message: 'Unknown method' } }));
    });
  });

  await new Promise((resolve) => mockMcpServer.listen(0, '127.0.0.1', resolve));
  const port = mockMcpServer.address().port;
  process.env.SWIGGY_MCP_URL = `http://127.0.0.1:${port}/mcp`;

  try {
    const cap = await inspectSwiggyMcpCapabilities();
    assert.strictEqual(cap.available, true);
    assert.strictEqual(cap.tools.length, 2);
    assert.strictEqual(cap.supported.restaurantDiscovery, true);
    assert.strictEqual(cap.supported.menuDiscovery, true);
    console.log('[PASS] Test 3: MCP tool discovery & capability analysis succeeded.');

    const disc = await discoverSwiggyRestaurants({ query: 'biryani' });
    assert.strictEqual(disc.mcpUsed, true);
    assert.strictEqual(disc.restaurants[0].restaurantName, 'MCP Test Biryani House');
    console.log('[PASS] Test 4: MCP restaurant discovery mapped to ComboCrew schema.');

    const menuRes = await fetchSwiggyMenu('mcp-rest-101');
    assert.strictEqual(menuRes.mcpUsed, true);
    assert.strictEqual(menuRes.menu.length, 3);
    assert.strictEqual(menuRes.menu[0].dietaryType, 'Veg');
    assert.strictEqual(menuRes.menu[1].dietaryType, 'Non-Veg');
    assert.strictEqual(menuRes.menu[2].available, false);
    console.log('[PASS] Test 5: MCP menu retrieval mapped prices, dietaryType, and availability.');

    // Verify compatibility with ComboCrew Mongoose Restaurant model & Recommendation Engine
    const restDoc = new Restaurant({
      ...disc.restaurants[0],
      menu: menuRes.menu,
    });
    await restDoc.validate();

    const groupDoc = new Group({
      groupName: 'MCP Integration Squad',
      groupCode: 'MCP2026',
      createdBy: 'Ananya',
      totalMembers: 2,
      totalBudget: 450,
      members: [
        {
          _id: new mongoose.Types.ObjectId(),
          name: 'Ananya',
          dietaryPreference: 'Veg',
          preferredFoodCategories: ['Biryani & Rice'],
          individualBudget: 200,
          spicePreference: 'Medium',
        },
        {
          _id: new mongoose.Types.ObjectId(),
          name: 'Kabir',
          dietaryPreference: 'Non-Veg',
          preferredFoodCategories: ['Biryani & Rice'],
          individualBudget: 230,
          spicePreference: 'Medium',
        },
      ],
    });

    const recRes = await generateRecommendationsFromDocs(groupDoc, restDoc);
    assert.strictEqual(recRes.ok, true);
    assert(recRes.recommendations.length > 0, 'Recommendation engine must generate combos from MCP-mapped menu');
    const budgetSaver = recRes.recommendations.find((r) => r.type === 'Budget Saver');
    const prefMatch = recRes.recommendations.find((r) => r.type === 'Preference Match');
    assert.strictEqual(budgetSaver.totalPrice, 370);
    assert.strictEqual(prefMatch.totalPrice, 395);
    console.log(
      `[PASS] Test 6: Recommendation engine generated valid combos from MCP-mapped menu (Budget Saver=₹${budgetSaver.totalPrice}, Preference Match=₹${prefMatch.totalPrice}).`
    );
  } finally {
    mockMcpServer.close();
    if (originalUrl !== undefined) {
      process.env.SWIGGY_MCP_URL = originalUrl;
    } else {
      delete process.env.SWIGGY_MCP_URL;
    }
  }

  console.log('\nAll Stage 2.6 Swiggy MCP service & compatibility tests passed.');
}

runSwiggyMcpTests().catch((err) => {
  console.error('\n[FAIL]', err);
  process.exit(1);
});
