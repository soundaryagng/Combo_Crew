import { apiRequest } from './api';

/**
 * Frontend service for inspecting Swiggy MCP status and supported capabilities
 * through ComboCrew's Express backend (never exposes MCP URLs or tokens).
 */
export const swiggyService = {
  getMcpStatus() {
    return apiRequest('/swiggy/status');
  },

  discoverMcpRestaurants(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/swiggy/restaurants${qs ? `?${qs}` : ''}`);
  },

  getMcpRestaurantMenu(externalId) {
    return apiRequest(`/swiggy/restaurants/${externalId}/menu`);
  },

  importMcpRestaurant(externalRestaurantId) {
    return apiRequest('/swiggy/import-restaurant', {
      method: 'POST',
      body: JSON.stringify({ externalRestaurantId }),
    });
  },
};
