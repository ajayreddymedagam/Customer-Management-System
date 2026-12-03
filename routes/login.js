const express = require("express");
const router = express.Router();
const User = require("../models/UserModel");
const bcrypt = require("bcryptjs");
const { generateToken } = require("../middleware/authMiddleware");
const { isNonEmptyString } = require("../utils/validation");

router.post("/", async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!isNonEmptyString(email) || typeof password !== "string" || password.length === 0) {
      return res.status(400).json({ message: "Email and Password are required" });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: "Invalid email or Password" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or Password" });
    }

    const token = await generateToken(user._id, user.name, user.role);

    res.status(200).json({
      message: "Login Successful",
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    res.status(500).json({ message: "Login failed", error: error.message });
  }
});

module.exports = router;
