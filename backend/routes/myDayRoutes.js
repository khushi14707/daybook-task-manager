const express = require("express");
const protect = require("../middleware/auth");
const {
  getMyDay,
  saveDailyPlan,
  addPriority,
  updatePriority,
  deletePriority,
  scheduleSlot,
  deleteScheduledSlot,
  carryForwardTasks,
} = require("../Controllers/myDayController");

const router = express.Router();
router.use(protect);

router.get("/", getMyDay);
router.put("/plan", saveDailyPlan);
router.post("/priorities", addPriority);
router.put("/priorities/:id", updatePriority);
router.delete("/priorities/:id", deletePriority);
router.post("/schedule", scheduleSlot);
router.delete("/schedule/:id", deleteScheduledSlot);
router.post("/carry-forward", carryForwardTasks);

module.exports = router;
