const express = require("express");
const protect = require("../middleware/auth");
const { getAnalyticsSummary } = require("../Controllers/analyticsController");

const router = express.Router();
router.use(protect);

router.get("/summary", getAnalyticsSummary);

module.exports = router;
