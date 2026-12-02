const express = require("express");
const protect = require("../middleware/auth");
const { getFocusSessions, createFocusSession } = require("../Controllers/focusController");

const router = express.Router();
router.use(protect);

router.get("/", getFocusSessions);
router.post("/", createFocusSession);

module.exports = router;
