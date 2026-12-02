const express = require("express");
const protect = require("../middleware/auth");
const {
  getNotifications,
  markAsRead,
  markAllRead,
  deleteNotification,
  updatePreferences,
} = require("../Controllers/notificationController");

const router = express.Router();
router.use(protect);

router.get("/", getNotifications);
router.put("/read-all", markAllRead);
router.put("/preferences", updatePreferences);
router.put("/:id/read", markAsRead);
router.delete("/:id", deleteNotification);

module.exports = router;
