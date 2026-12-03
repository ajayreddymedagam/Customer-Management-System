const express = require("express");
const router = express.Router();
const User = require("../models/UserModel");
const bcrypt = require("bcryptjs");
const { generateToken } = require("../middleware/authMiddleware");
const { isNonEmptyString, isValidEmail, handleRouteError } = require("../utils/validation");

router.post("/", async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (!isNonEmptyString(name) || !isNonEmptyString(email) || typeof password !== "string" || password.length === 0) {
      return res.status(400).json({ message: "All required fields must be provided" });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ message: "User already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // role is NOT read from req.body, so nobody can register themselves as admin
    const user = new User({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
    });
    await user.save();

    const token = await generateToken(user._id, user.name, user.role);

    res.status(201).json({
      message: "Registration successful",
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    return handleRouteError(res, error, "Registration Failed", "User already registered");
  }
});

module.exports = router;
