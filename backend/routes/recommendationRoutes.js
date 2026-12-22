const express = require('express');
const { requireDatabase } = require('../middleware/errorMiddleware');
const {
  generateComboRecommendations,
  customizeRecommendedCombo,
  generateCompleteGroupCombosController,
} = require('../controllers/recommendationController');

const router = express.Router();

// Require live MongoDB connection for recommendation endpoints
router.use(requireDatabase);

router.post('/generate', generateComboRecommendations);
router.post('/customize', customizeRecommendedCombo);
router.post('/complete-combos', generateCompleteGroupCombosController);

module.exports = router;
