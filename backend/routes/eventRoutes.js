const express = require("express");
const protect = require("../middleware/auth");
const {
  getEvents,
  getUnifiedSchedule,
  createEvent,
  updateEvent,
  deleteEvent,
} = require("../Controllers/eventController");

const router = express.Router();
router.use(protect);

router.get("/schedule", getUnifiedSchedule);
router.get("/", getEvents);
router.post("/", createEvent);
router.put("/:id", updateEvent);
router.delete("/:id", deleteEvent);

module.exports = router;
