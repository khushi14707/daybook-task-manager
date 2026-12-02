const express = require("express");
const protect = require("../middleware/auth");
const { askAssistant, confirmSuggestions } = require("../Controllers/aiController");

const router = express.Router();
router.use(protect);

router.post("/ask", askAssistant);
router.post("/confirm", confirmSuggestions);

module.exports = router;
