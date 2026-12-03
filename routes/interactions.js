const express = require("express");
const router = express.Router({ mergeParams: true });
const mongoose = require("mongoose");
const Customer = require("../models/CustomerModel");
const Interaction = require("../models/InteractionModel");
const { verifyToken } = require("../middleware/authMiddleware");
const { isNonEmptyString, handleRouteError } = require("../utils/validation");

const VALID_TYPES = Interaction.schema.path("type").enumValues;

// ADD interaction to a customer
router.post("/", verifyToken, async (req, res) => {
  try {
    const { customerId } = req.params;
    const { type, summary, date } = req.body || {};

    if (!mongoose.isValidObjectId(customerId)) {
      return res.status(400).json({ message: "Invalid customer id" });
    }
    if (!isNonEmptyString(type) || !isNonEmptyString(summary)) {
      return res.status(400).json({ message: "Type and summary are required" });
    }
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ message: "Invalid interaction type" });
    }
    if (date !== undefined) {
      const parsedDate = typeof date === "string" || typeof date === "number" ? new Date(date) : null;
      if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ message: "Invalid date" });
      }
    }

    const customer = await Customer.findById(customerId);
    if (!customer) {
      return res.status(404).json({ message: "Customer not found" });
    }

    const interaction = new Interaction({
      customer: customerId,
      type,
      summary: summary.trim(),
      date,
      createdBy: req.user.id,
    });
    await interaction.save();

    res.status(201).json({ message: "Interaction added successfully", interaction });
  } catch (error) {
    return handleRouteError(res, error, "Failed to add interaction");
  }
});

// LIST interactions of a customer
router.get("/", verifyToken, async (req, res) => {
  try {
    const { customerId } = req.params;
    if (!mongoose.isValidObjectId(customerId)) {
      return res.status(400).json({ message: "Invalid customer id" });
    }
    const customer = await Customer.findById(customerId);
    if (!customer) {
      return res.status(404).json({ message: "Customer not found" });
    }
    const interactions = await Interaction.find({ customer: customerId })
      .sort({ date: -1 })
      .populate("createdBy", "name");

    res.status(200).json({ message: "Interactions fetched successfully", interactions });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch interactions", error: error.message });
  }
});

module.exports = router;
