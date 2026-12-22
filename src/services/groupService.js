import { apiRequest } from './api';

/**
 * Group API Service
 */
export const groupService = {
  createGroup(groupPayload) {
    return apiRequest('/groups', {
      method: 'POST',
      body: JSON.stringify(groupPayload),
    });
  },

  getAllGroups() {
    return apiRequest('/groups');
  },

  getGroupById(groupId) {
    return apiRequest(`/groups/${groupId}`);
  },

  updateGroup(groupId, updatePayload) {
    return apiRequest(`/groups/${groupId}`, {
      method: 'PUT',
      body: JSON.stringify(updatePayload),
    });
  },

  addMember(groupId, memberPayload) {
    return apiRequest(`/groups/${groupId}/members`, {
      method: 'POST',
      body: JSON.stringify(memberPayload),
    });
  },

  removeMember(groupId, memberId) {
    return apiRequest(`/groups/${groupId}/members/${memberId}`, {
      method: 'DELETE',
    });
  },

  replaceMemberDish(groupId, { memberId, menuItemId }) {
    return apiRequest(`/groups/${groupId}/replace-dish`, {
      method: 'PUT',
      body: JSON.stringify({ memberId, menuItemId }),
    });
  },

  savePlatterCustomization(groupId, platterPayload) {
    return apiRequest(`/groups/${groupId}/platter`, {
      method: 'PUT',
      body: JSON.stringify(platterPayload),
    });
  },

  confirmOrder(groupId, confirmPayload = {}) {
    return apiRequest(`/groups/${groupId}/confirm-order`, {
      method: 'POST',
      body: JSON.stringify(confirmPayload),
    });
  },

  getConfirmedOrder(groupId) {
    return apiRequest(`/groups/${groupId}/order`);
  },
};
