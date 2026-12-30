
const express = require('express');
const router = express.Router();

const protect = require('../middleware/authMiddleware');
const profileController = require('../controllers/profileController');

router.use(protect);

router.get('/', profileController.getProfile);
router.patch('/', profileController.updateProfile);

module.exports = router;
