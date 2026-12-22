import { apiRequest } from './api';

/**
 * Smart Recommendation API Service
 */
export const recommendationService = {
  generateRecommendations({ groupId, restaurantId }) {
    return apiRequest('/recommendations/generate', {
      method: 'POST',
      body: JSON.stringify({ groupId, restaurantId }),
    });
  },

  customizeRecommendation(payload) {
    return apiRequest('/recommendations/customize', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  generateCompleteGroupCombos(payload) {
    return apiRequest('/recommendations/complete-combos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
