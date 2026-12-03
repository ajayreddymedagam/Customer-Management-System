const express = require("express");
const router = express.Router();
const Customer = require("../models/CustomerModel");
const Interaction = require("../models/InteractionModel");
const { verifyToken } = require("../middleware/authMiddleware");

router.get("/stats", verifyToken, async (req, res) => {
  try {
    const byStatus = await Customer.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);
    const totalCustomers = await Customer.countDocuments();
    const recentInteractions = await Interaction.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("customer", "name");

    res.status(200).json({
      message: "Dashboard stats fetched successfully",
      totalCustomers,
      byStatus,
      recentInteractions,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch dashboard stats", error: error.message });
  }
});

module.exports = router;
