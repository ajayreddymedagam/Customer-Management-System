
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");

const app = express();

app.use(cors());
app.use(express.json());

// Handle malformed JSON payloads cleanly
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return res.status(400).json({ message: "Invalid JSON payload" });
    }
    return next(err);
});

// Home route
app.get("/", (req, res) => {
    res.json({
        message: "Customer Management System API is running"
    });
});

// API routes
app.use("/api/register", require("./routes/register"));
app.use("/api/login", require("./routes/login"));
app.use("/api/profile", require("./routes/getProfile"));
app.use("/api/customers", require("./routes/customers"));
app.use("/api/customers/:customerId/interactions", require("./routes/interactions"));
app.use("/api/dashboard", require("./routes/dashboard"));

// 404 handler
app.use((req, res) => {
    res.status(404).json({ message: "Route not found" });
});

// Fallback error handler
app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ message: err.message || "Internal server error" });
});

const PORT = process.env.PORT || 4000;

if (require.main === module) {
    connectDB().then(() => {
        app.listen(PORT, () => {
            console.log(`Server is running at ${PORT} port`);
        });
    });
}

module.exports = app;
