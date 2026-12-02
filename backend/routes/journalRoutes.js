const express = require("express");
const protect = require("../middleware/auth");
const {
  getEntries,
  getEntryDates,
  createEntry,
  updateEntry,
  deleteEntry,
} = require("../Controllers/journalController");

const router = express.Router();
router.use(protect);

router.get("/dates", getEntryDates);
router.get("/", getEntries);
router.post("/", createEntry);
router.put("/:id", updateEntry);
router.delete("/:id", deleteEntry);

module.exports = router;
