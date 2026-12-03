const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const Customer = require("../models/CustomerModel");
const Interaction = require("../models/InteractionModel");
const { verifyToken, adminOnly } = require("../middleware/authMiddleware");
const {
  isNonEmptyString,
  isValidEmail,
  escapeRegex,
  handleRouteError,
} = require("../utils/validation");

const VALID_STATUSES = Customer.schema.path("status").enumValues;
const OPTIONAL_STRING_FIELDS = ["phone", "company", "address", "notes"];

const validateOptionalStringFields = (body) => {
  for (const field of OPTIONAL_STRING_FIELDS) {
    if (body[field] !== undefined && typeof body[field] !== "string") {
      return `Invalid ${field} value`;
    }
  }
  return null;
};

// CREATE customer
router.post("/", verifyToken, async (req, res) => {
  try {
    const body = req.body || {};
    const { name, email, phone, company, address, status, notes } = body;

    if (!isNonEmptyString(name) || !isNonEmptyString(email)) {
      return res.status(400).json({ message: "Name and email are required" });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }
    if (status !== undefined && (typeof status !== "string" || !VALID_STATUSES.includes(status))) {
      return res.status(400).json({ message: "Invalid customer status" });
    }
    const fieldError = validateOptionalStringFields(body);
    if (fieldError) {
      return res.status(400).json({ message: fieldError });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingCustomer = await Customer.findOne({ email: normalizedEmail });
    if (existingCustomer) {
      return res.status(409).json({ message: "Customer already exists" });
    }

    const customer = new Customer({
      name: name.trim(),
      email: normalizedEmail,
      phone,
      company,
      address,
      status,
      notes,
      createdBy: req.user.id,
    });
    await customer.save();

    res.status(201).json({ message: "Customer created successfully", customer });
  } catch (error) {
    return handleRouteError(res, error, "Failed to create customer", "Customer already exists");
  }
});

// GET all customers (search, status filter, pagination)
router.get("/", verifyToken, async (req, res) => {
  try {
    const { search, status, page = "1", limit = "10" } = req.query;

    const parsedPage = Number(page);
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      return res.status(400).json({ message: "Invalid page parameter" });
    }
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      return res.status(400).json({ message: "Invalid limit parameter" });
    }

    const query = {};

    if (status !== undefined && status !== "") {
      if (typeof status !== "string" || !VALID_STATUSES.includes(status)) {
        return res.status(400).json({ message: "Invalid status filter" });
      }
      query.status = status;
    }

    if (search !== undefined && search !== "") {
      if (typeof search !== "string") {
        return res.status(400).json({ message: "Invalid search parameter" });
      }
      const safeSearch = escapeRegex(search.trim());
      if (safeSearch) {
        query.$or = [
          { name: { $regex: safeSearch, $options: "i" } },
          { email: { $regex: safeSearch, $options: "i" } },
          { company: { $regex: safeSearch, $options: "i" } },
        ];
      }
    }

    const customers = await Customer.find(query)
      .sort({ createdAt: -1 })
      .skip((parsedPage - 1) * parsedLimit)
      .limit(parsedLimit);
    const total = await Customer.countDocuments(query);

    res.status(200).json({
      message: "Customers fetched successfully",
      total,
      page: parsedPage,
      customers,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch customers", error: error.message });
  }
});

// GET one customer
router.get("/:id", verifyToken, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid customer id" });
    }
    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      return res.status(404).json({ message: "Customer not found" });
    }
    res.status(200).json({ message: "Customer Details fetched successfully", customer });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch customer", error: error.message });
  }
});

// UPDATE customer
router.put("/:id", verifyToken, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid customer id" });
    }

    const body = req.body || {};
    const { name, email, status } = body;
    const updates = {};

    if (name !== undefined) {
      if (!isNonEmptyString(name)) {
        return res.status(400).json({ message: "Invalid name" });
      }
      updates.name = name.trim();
    }

    if (email !== undefined) {
      if (!isValidEmail(email)) {
        return res.status(400).json({ message: "Invalid email format" });
      }
      updates.email = email.trim().toLowerCase();
    }

    if (status !== undefined) {
      if (typeof status !== "string" || !VALID_STATUSES.includes(status)) {
        return res.status(400).json({ message: "Invalid customer status" });
      }
      updates.status = status;
    }

    const fieldError = validateOptionalStringFields(body);
    if (fieldError) {
      return res.status(400).json({ message: fieldError });
    }
    for (const field of OPTIONAL_STRING_FIELDS) {
      if (body[field] !== undefined) {
        updates[field] = body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No valid update fields provided" });
    }

    const customer = await Customer.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!customer) {
      return res.status(404).json({ message: "Customer not found" });
    }
    res.status(200).json({ message: "Customer updated successfully", customer });
  } catch (error) {
    return handleRouteError(res, error, "Failed to update customer", "Email already in use");
  }
});

// DELETE customer (admin only)
router.delete("/:id", verifyToken, adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid customer id" });
    }
    const customer = await Customer.findByIdAndDelete(req.params.id);
    if (!customer) {
      return res.status(404).json({ message: "Customer not found" });
    }
    await Interaction.deleteMany({ customer: customer._id });
    res.status(200).json({ message: "Customer deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete customer", error: error.message });
  }
});

module.exports = router;
