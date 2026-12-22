const express = require('express');
const { requireDatabase } = require('../middleware/errorMiddleware');
const {
  createCombo,
  getAllCombos,
  getComboById,
  updateCombo,
} = require('../controllers/comboController');

const router = express.Router();

// Require an active MongoDB connection for all combo endpoints
router.use(requireDatabase);

router.route('/').post(createCombo).get(getAllCombos);
router.route('/:id').get(getComboById).put(updateCombo);

module.exports = router;
