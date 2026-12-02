const express = require("express");
const protect = require("../middleware/auth");
const {
  getGoals,
  createGoal,
  updateGoal,
  deleteGoal,
  addMilestone,
  toggleMilestone,
  deleteMilestone,
} = require("../Controllers/goalController");

const router = express.Router();
router.use(protect);

router.get("/", getGoals);
router.post("/", createGoal);
router.put("/:id", updateGoal);
router.delete("/:id", deleteGoal);
router.post("/:id/milestones", addMilestone);
router.put("/:id/milestones/:milestoneId/toggle", toggleMilestone);
router.delete("/:id/milestones/:milestoneId", deleteMilestone);

module.exports = router;
