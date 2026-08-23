const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../db");

const generateToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "30d" });

const PROFILE_FIELDS = "id, name, username, email, phone, occupation, bio, created_at";

exports.registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email.toLowerCase());
    if (existing) return res.status(400).json({ message: "Email already registered" });

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = db
      .prepare("INSERT INTO users (name, email, password) VALUES (?, ?, ?)")
      .run(name.trim(), email.toLowerCase(), hashedPassword);

    const userId = result.lastInsertRowid;

    res.status(201).json({
      id: userId,
      name: name.trim(),
      email: email.toLowerCase(),
      token: generateToken(userId),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email?.toLowerCase());

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    res.json({
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      phone: user.phone,
      occupation: user.occupation,
      bio: user.bio,
      token: generateToken(user.id),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getProfile = (req, res) => {
  try {
    const user = db.prepare(`SELECT ${PROFILE_FIELDS} FROM users WHERE id = ?`).get(req.userId);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateProfile = (req, res) => {
  try {
    const { name, username, phone, occupation, bio } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (username && username.trim() !== user.username) {
      const taken = db
        .prepare("SELECT id FROM users WHERE username = ? AND id != ?")
        .get(username.trim(), req.userId);
      if (taken) return res.status(400).json({ message: "Username already taken" });
    }

    db.prepare(
      "UPDATE users SET name = ?, username = ?, phone = ?, occupation = ?, bio = ? WHERE id = ?"
    ).run(
      name ?? user.name,
      username !== undefined ? username.trim() || null : user.username,
      phone ?? user.phone,
      occupation ?? user.occupation,
      bio ?? user.bio,
      req.userId
    );

    const updated = db.prepare(`SELECT ${PROFILE_FIELDS} FROM users WHERE id = ?`).get(req.userId);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "Both current and new password are required" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: "New password must be at least 6 characters" });
    }

    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const match = await bcrypt.compare(currentPassword, user.password);
    if (!match) return res.status(401).json({ message: "Current password is incorrect" });

    const hashed = await bcrypt.hash(newPassword, 10);
    db.prepare("UPDATE users SET password = ? WHERE id = ?").run(hashed, user.id);

    res.json({ message: "Password updated successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};