const express = require("express");
const protect = require("../middleware/auth");
const {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  changePassword,
} = require("../Controllers/authController");

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/profile", protect, getProfile);
router.put("/profile", protect, updateProfile);
router.put("/change-password", protect, changePassword);

module.exports = router;