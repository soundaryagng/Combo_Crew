import { apiRequest } from './api';

/**
 * Combo API Service
 */
export const comboService = {
  getAvailableCombos() {
    return apiRequest('/combos');
  },

  getComboById(comboId) {
    return apiRequest(`/combos/${comboId}`);
  },

  createCombo(comboPayload) {
    return apiRequest('/combos', {
      method: 'POST',
      body: JSON.stringify(comboPayload),
    });
  },

  updateCombo(comboId, updatePayload) {
    return apiRequest(`/combos/${comboId}`, {
      method: 'PUT',
      body: JSON.stringify(updatePayload),
    });
  },
};
