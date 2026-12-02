const express = require("express");
const protect = require("../middleware/auth");
const {
  getHabits,
  createHabit,
  updateHabit,
  toggleHabitLog,
  deleteHabit,
} = require("../Controllers/habitController");

const router = express.Router();
router.use(protect);

router.get("/", getHabits);
router.post("/", createHabit);
router.put("/:id", updateHabit);
router.post("/:id/toggle", toggleHabitLog);
router.delete("/:id", deleteHabit);

module.exports = router;
