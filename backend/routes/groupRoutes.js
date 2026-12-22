const express = require('express');
const { requireDatabase } = require('../middleware/errorMiddleware');
const {
  createGroup,
  getAllGroups,
  getGroupById,
  updateGroup,
  addGroupMember,
  removeGroupMember,
  replaceMemberDish,
  savePlatterCustomization,
  confirmGroupOrder,
  getConfirmedOrder,
} = require('../controllers/groupController');

const router = express.Router();

// Require an active MongoDB connection for all group endpoints
router.use(requireDatabase);

router.route('/').post(createGroup).get(getAllGroups);
router.route('/:id').get(getGroupById).put(updateGroup);
router.route('/:id/members').post(addGroupMember);
router.route('/:id/members/:memberId').delete(removeGroupMember);
router.route('/:id/replace-dish').put(replaceMemberDish);
router.route('/:id/platter').put(savePlatterCustomization);
router.route('/:id/confirm-order').post(confirmGroupOrder);
router.route('/:id/order').get(getConfirmedOrder);

module.exports = router;
