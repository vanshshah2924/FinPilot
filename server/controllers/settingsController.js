
const User = require('../models/User');

const getSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId)
      .select('currency preferences');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    return res.status(200).json({
      success: true,
      settings: {
        currency: user.currency,
        theme: user.preferences?.theme || 'dark',
        notifications: {
          budgetAlerts:
            user.preferences?.notifications?.budgetAlerts ?? true,
          goalUpdates:
            user.preferences?.notifications?.goalUpdates ?? true,
          emailNotifications:
            user.preferences?.notifications?.emailNotifications ?? false
        }
      }
    });
  } catch (error) {
    console.error('Get Settings Error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve settings'
    });
  }
};

const updateSettings = async (req, res) => {
  try {
    const { currency, theme, notifications } = req.body || {};
    const allowedFields = ['currency', 'theme', 'notifications'];

    const invalidFields = Object.keys(req.body || {}).filter(
      key => !allowedFields.includes(key)
    );

    if (invalidFields.length) {
      return res.status(400).json({
        success: false,
        message: `Unsupported settings: ${invalidFields.join(', ')}`
      });
    }

    const updates = {};

    if (currency !== undefined) {
      if (!['INR', 'USD', 'EUR', 'GBP'].includes(currency)) {
        return res.status(400).json({
          success: false,
          message: 'Currency must be INR, USD, EUR, or GBP'
        });
      }
      updates.currency = currency;
    }

    if (theme !== undefined) {
      if (!['dark', 'light', 'system'].includes(theme)) {
        return res.status(400).json({
          success: false,
          message: 'Theme must be dark, light, or system'
        });
      }
      updates['preferences.theme'] = theme;
    }

    if (notifications !== undefined) {
      if (
        !notifications ||
        typeof notifications !== 'object' ||
        Array.isArray(notifications)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Notifications must be an object'
        });
      }

      const allowedNotifications = [
        'budgetAlerts',
        'goalUpdates',
        'emailNotifications'
      ];

      const invalidNotifications = Object.keys(notifications).filter(
        key => !allowedNotifications.includes(key)
      );

      if (invalidNotifications.length) {
        return res.status(400).json({
          success: false,
          message: `Unsupported notification settings: ${invalidNotifications.join(', ')}`
        });
      }

      for (const [key, value] of Object.entries(notifications)) {
        if (typeof value !== 'boolean') {
          return res.status(400).json({
            success: false,
            message: `${key} must be true or false`
          });
        }

        updates[`preferences.notifications.${key}`] = value;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Provide at least one valid setting to update'
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('currency preferences');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Settings updated successfully',
      settings: {
        currency: user.currency,
        theme: user.preferences?.theme || 'dark',
        notifications: {
          budgetAlerts:
            user.preferences?.notifications?.budgetAlerts ?? true,
          goalUpdates:
            user.preferences?.notifications?.goalUpdates ?? true,
          emailNotifications:
            user.preferences?.notifications?.emailNotifications ?? false
        }
      }
    });
  } catch (error) {
    console.error('Update Settings Error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to update settings'
    });
  }
};

module.exports = {
  getSettings,
  updateSettings
};
