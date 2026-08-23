const express = require("express");
const protect = require("../middleware/auth");
const {
  getTasks,
  getTrash,
  createTask,
  updateTask,
  deleteTask,
  restoreTask,
  permanentDeleteTask,
} = require("../Controllers/taskController");
const {
  getSubtasks,
  createSubtask,
  toggleSubtask,
  deleteSubtask,
} = require("../Controllers/subtaskController");

const router = express.Router();

router.use(protect);

router.get("/trash", getTrash);
router.get("/", getTasks);
router.post("/", createTask);
router.put("/:id", updateTask);
router.delete("/:id", deleteTask);
router.put("/:id/restore", restoreTask);
router.delete("/:id/permanent", permanentDeleteTask);

router.get("/:taskId/subtasks", getSubtasks);
router.post("/:taskId/subtasks", createSubtask);
router.put("/:taskId/subtasks/:subtaskId", toggleSubtask);
router.delete("/:taskId/subtasks/:subtaskId", deleteSubtask);

module.exports = router;