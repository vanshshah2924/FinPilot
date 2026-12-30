
const express = require('express');
const router = express.Router();

const protect = require('../middleware/authMiddleware');
const settingsController = require('../controllers/settingsController');

router.use(protect);

router.get('/', settingsController.getSettings);
router.patch('/', settingsController.updateSettings);

module.exports = router;
