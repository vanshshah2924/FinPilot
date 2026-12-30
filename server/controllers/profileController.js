
const User = require('../models/User');

const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    return res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('Get profile error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve profile',
    });
  }
};

const updateProfile = async (req, res) => {
  try {
    const allowedFields = ['name', 'phone'];
    const keys = Object.keys(req.body || {});
    const rejected = keys.filter((key) => !allowedFields.includes(key));

    if (rejected.length) {
      return res.status(400).json({
        success: false,
        message: `Cannot update: ${rejected.join(', ')}`,
      });
    }

    if (!keys.length) {
      return res.status(400).json({
        success: false,
        message: 'Provide at least one field to update',
      });
    }

    const updates = {};

    if (req.body.name !== undefined) {
      if (
        typeof req.body.name !== 'string' ||
        req.body.name.trim().length < 2 ||
        req.body.name.trim().length > 80
      ) {
        return res.status(400).json({
          success: false,
          message: 'Name must contain between 2 and 80 characters',
        });
      }
      updates.name = req.body.name.trim();
    }

    if (req.body.phone !== undefined) {
      if (typeof req.body.phone !== 'string' || req.body.phone.length > 20) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid phone number',
        });
      }
      updates.phone = req.body.phone.trim();
    }

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user,
    });
  } catch (error) {
    console.error('Update profile error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to update profile',
    });
  }
};

module.exports = { getProfile, updateProfile };
