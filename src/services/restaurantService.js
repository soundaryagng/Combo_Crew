import { apiRequest } from './api';

/**
 * Restaurant API Service
 */
export const restaurantService = {
  getActiveRestaurants() {
    return apiRequest('/restaurants');
  },

  getRestaurantById(restaurantId) {
    return apiRequest(`/restaurants/${restaurantId}`);
  },

  getRestaurantMenu(restaurantId, { dietaryType, includeUnavailable = true } = {}) {
    const params = new URLSearchParams();
    if (dietaryType) params.set('dietaryType', dietaryType);
    if (includeUnavailable) params.set('includeUnavailable', 'true');
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest(`/restaurants/${restaurantId}/menu${qs}`);
  },

  getRestaurantCombos(restaurantId) {
    return apiRequest(`/restaurants/${restaurantId}/combos`);
  },

  seedDemoRestaurants() {
    return apiRequest('/restaurants/seed-demo', {
      method: 'POST',
    });
  },
};
