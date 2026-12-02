const express = require("express");
const protect = require("../middleware/auth");
const {
  exportJournal,
  exportNotes,
  createFullBackup,
  restoreBackup,
  getBackupHistory,
} = require("../Controllers/backupController");

const router = express.Router();
router.use(protect);

router.get("/export/journal", exportJournal);
router.get("/export/notes", exportNotes);
router.get("/full", createFullBackup);
router.post("/restore", restoreBackup);
router.get("/history", getBackupHistory);

module.exports = router;
