const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const path = require("node:path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const app = require("../app");
const connectDB = require("../config/db");
const User = require("../models/UserModel");
const Customer = require("../models/CustomerModel");
const Interaction = require("../models/InteractionModel");
const { generateToken } = require("../middleware/authMiddleware");

const runId = Date.now();
const testUserEmail = `teststaff_${runId}@example.com`;
const testAdminEmail = `testadmin_${runId}@example.com`;
const custEmail1 = `cust1_${runId}@example.com`;
const custEmail2 = `cust2_${runId}@example.com`;
const nonExistentId = new mongoose.Types.ObjectId().toString();

let server;
let baseUrl;
let staffToken;
let adminToken;
let customerId1;
let customerId2;

async function api(method, urlPath, { token, body, rawBody, headers = {} } = {}) {
  const hdrs = { ...headers };
  if (token) hdrs.Authorization = `Bearer ${token}`;
  if (body !== undefined) hdrs["Content-Type"] = "application/json";

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: hdrs,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, text, json };
}

test.before(async () => {
  await connectDB();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await Interaction.deleteMany({
    customer: { $in: [customerId1, customerId2].filter(Boolean) },
  });
  await Customer.deleteMany({
    email: { $in: [custEmail1, custEmail2] },
  });
  await User.deleteMany({
    email: { $in: [testUserEmail, testAdminEmail] },
  });
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

test("Health check and 404 handler", async () => {
  const home = await api("GET", "/");
  assert.equal(home.status, 200);
  assert.equal(home.json.message, "Customer Management System API is running");

  const missing = await api("GET", "/api/does-not-exist");
  assert.equal(missing.status, 404);
  assert.equal(missing.json.message, "Route not found");
});

test("Malformed JSON returns 400 JSON", async () => {
  const res = await api("POST", "/api/register", {
    rawBody: "{bad json",
    headers: { "Content-Type": "application/json" },
  });
  assert.equal(res.status, 400);
  assert.equal(res.json.message, "Invalid JSON payload");
});

test("Register validation, role enforcement, and duplicate check", async () => {
  const missingBody = await api("POST", "/api/register");
  assert.equal(missingBody.status, 400);

  const nonStringEmail = await api("POST", "/api/register", {
    body: { name: "User", email: { $ne: "" }, password: "Password123!" },
  });
  assert.equal(nonStringEmail.status, 400);

  const invalidEmail = await api("POST", "/api/register", {
    body: { name: "User", email: "not-an-email", password: "Password123!" },
  });
  assert.equal(invalidEmail.status, 400);

  const whitespaceName = await api("POST", "/api/register", {
    body: { name: "   ", email: `ws_${runId}@example.com`, password: "Password123!" },
  });
  assert.equal(whitespaceName.status, 400);

  const valid = await api("POST", "/api/register", {
    body: { name: "Test Staff", email: testUserEmail, password: "Password123!", role: "admin" },
  });
  assert.equal(valid.status, 201);
  assert.ok(valid.json.token);
  assert.equal(valid.json.user.role, "staff");
  staffToken = valid.json.token;

  const duplicate = await api("POST", "/api/register", {
    body: { name: "Test Staff", email: testUserEmail, password: "Password123!" },
  });
  assert.equal(duplicate.status, 409);
});

test("Login validation and authentication", async () => {
  const missingBody = await api("POST", "/api/login");
  assert.equal(missingBody.status, 400);

  const nonStringEmail = await api("POST", "/api/login", {
    body: { email: { $ne: null }, password: "Password123!" },
  });
  assert.equal(nonStringEmail.status, 400);

  const wrongPass = await api("POST", "/api/login", {
    body: { email: testUserEmail, password: "wrong" },
  });
  assert.equal(wrongPass.status, 401);

  const valid = await api("POST", "/api/login", {
    body: { email: testUserEmail, password: "Password123!" },
  });
  assert.equal(valid.status, 200);
  assert.ok(valid.json.token);
  staffToken = valid.json.token;
});

test("Auth middleware enforces Bearer scheme and JSON 401 responses", async () => {
  const noToken = await api("GET", "/api/profile");
  assert.equal(noToken.status, 401);
  assert.equal(noToken.json.message, "Token is not provided");

  const wrongScheme = await api("GET", "/api/profile", {
    headers: { Authorization: `Token ${staffToken}` },
  });
  assert.equal(wrongScheme.status, 401);
  assert.equal(wrongScheme.json.message, "Token is not provided");

  const invalidToken = await api("GET", "/api/profile", { token: "invalid.jwt.token" });
  assert.equal(invalidToken.status, 401);
  assert.equal(invalidToken.json.message, "Unauthorized Access: Token is Invalid");

  const valid = await api("GET", "/api/profile", { token: staffToken });
  assert.equal(valid.status, 200);
  assert.equal(valid.json.user.email, testUserEmail);
  assert.equal(valid.json.user.password, undefined);
});

test("Customer CRUD, search regex escaping, filters, and pagination validation", async () => {
  const missingBody = await api("POST", "/api/customers", { token: staffToken });
  assert.equal(missingBody.status, 400);

  const badStatus = await api("POST", "/api/customers", {
    token: staffToken,
    body: { name: "Bad", email: `bad_${runId}@example.com`, status: "vip" },
  });
  assert.equal(badStatus.status, 400);

  const whitespaceName = await api("POST", "/api/customers", {
    token: staffToken,
    body: { name: "   ", email: `ws2_${runId}@example.com` },
  });
  assert.equal(whitespaceName.status, 400);

  const c1 = await api("POST", "/api/customers", {
    token: staffToken,
    body: {
      name: "Acme (Test)+User",
      email: custEmail1,
      phone: "1234567890",
      company: "Acme Corp",
      status: "lead",
    },
  });
  assert.equal(c1.status, 201);
  customerId1 = c1.json.customer._id;

  const c2 = await api("POST", "/api/customers", {
    token: staffToken,
    body: {
      name: "Beta Client",
      email: custEmail2,
      company: "Beta LLC",
      status: "active",
    },
  });
  assert.equal(c2.status, 201);
  customerId2 = c2.json.customer._id;

  const dup = await api("POST", "/api/customers", {
    token: staffToken,
    body: { name: "Dup", email: custEmail1 },
  });
  assert.equal(dup.status, 409);

  // Special regex characters including unclosed '(' should not crash
  const specialRegex = await api("GET", `/api/customers?search=${encodeURIComponent("(Test")}`, {
    token: staffToken,
  });
  assert.equal(specialRegex.status, 200);
  assert.ok(specialRegex.json.customers.some((c) => c._id === customerId1));

  // Pagination & filter validation
  const pageZero = await api("GET", "/api/customers?page=0&limit=5", { token: staffToken });
  assert.equal(pageZero.status, 400);

  const badPage = await api("GET", "/api/customers?page=abc&limit=0", { token: staffToken });
  assert.equal(badPage.status, 400);

  const badStatusFilter = await api("GET", "/api/customers?status=vip", { token: staffToken });
  assert.equal(badStatusFilter.status, 400);

  const filtered = await api(
    "GET",
    `/api/customers?status=active&search=${encodeURIComponent(custEmail2)}`,
    { token: staffToken }
  );
  assert.equal(filtered.status, 200);
  assert.equal(filtered.json.total, 1);
  assert.equal(filtered.json.customers[0]._id, customerId2);

  // Get one
  assert.equal((await api("GET", "/api/customers/not-an-id", { token: staffToken })).status, 400);
  assert.equal((await api("GET", `/api/customers/${nonExistentId}`, { token: staffToken })).status, 404);

  const getOne = await api("GET", `/api/customers/${customerId1}`, { token: staffToken });
  assert.equal(getOne.status, 200);
  assert.equal(getOne.json.customer._id, customerId1);

  // Update
  assert.equal((await api("PUT", `/api/customers/${customerId1}`, { token: staffToken })).status, 400);
  assert.equal(
    (await api("PUT", `/api/customers/${customerId1}`, { token: staffToken, body: { status: "vip" } })).status,
    400
  );
  assert.equal(
    (await api("PUT", `/api/customers/${customerId1}`, { token: staffToken, body: { email: custEmail2 } })).status,
    409
  );

  const updated = await api("PUT", `/api/customers/${customerId1}`, {
    token: staffToken,
    body: { status: "active", notes: "Updated notes" },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.customer.status, "active");
});

test("Interactions validation, 404 on missing customer, and dashboard stats", async () => {
  assert.equal(
    (await api("POST", `/api/customers/${customerId1}/interactions`, { token: staffToken })).status,
    400
  );
  assert.equal(
    (
      await api("POST", `/api/customers/${customerId1}/interactions`, {
        token: staffToken,
        body: { type: "sms", summary: "Sent SMS" },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await api("POST", `/api/customers/${customerId1}/interactions`, {
        token: staffToken,
        body: { type: "call", summary: "Call", date: "not-a-date" },
      })
    ).status,
    400
  );

  const created = await api("POST", `/api/customers/${customerId1}/interactions`, {
    token: staffToken,
    body: { type: "call", summary: "Intro call" },
  });
  assert.equal(created.status, 201);

  const missingCustInteractions = await api("GET", `/api/customers/${nonExistentId}/interactions`, {
    token: staffToken,
  });
  assert.equal(missingCustInteractions.status, 404);

  const list = await api("GET", `/api/customers/${customerId1}/interactions`, { token: staffToken });
  assert.equal(list.status, 200);
  assert.equal(list.json.interactions.length, 1);

  const stats = await api("GET", "/api/dashboard/stats", { token: staffToken });
  assert.equal(stats.status, 200);
  assert.equal(typeof stats.json.totalCustomers, "number");
  assert.ok(Array.isArray(stats.json.byStatus));
});

test("Delete customer requires admin role and cascades interactions", async () => {
  const staffDelete = await api("DELETE", `/api/customers/${customerId1}`, { token: staffToken });
  assert.equal(staffDelete.status, 403);

  const hashedPassword = await bcrypt.hash("AdminPass123!", 10);
  const adminUser = await User.create({
    name: "Test Admin",
    email: testAdminEmail,
    password: hashedPassword,
    role: "admin",
  });
  adminToken = await generateToken(adminUser._id, adminUser.name, adminUser.role);

  const adminDelete = await api("DELETE", `/api/customers/${customerId1}`, { token: adminToken });
  assert.equal(adminDelete.status, 200);

  const remaining = await Interaction.countDocuments({ customer: customerId1 });
  assert.equal(remaining, 0);
});
