const jwt = require("jsonwebtoken");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const generateToken = async (userid, name, role) => {
  const token = await jwt.sign(
    { id: userid, user_name: name, user_role: role },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
  return token;
};

const verifyToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader || typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Token is not provided" });
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: "Token is not provided" });
  }
  try {
    const decodedToken = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decodedToken;
  } catch (err) {
    return res.status(401).json({ message: "Unauthorized Access: Token is Invalid" });
  }
  return next();
};

const adminOnly = (req, res, next) => {
  if (!req.user || req.user.user_role !== "admin") {
    return res.status(403).json({ message: "Access denied: Admins only" });
  }
  return next();
};

module.exports = { generateToken, verifyToken, adminOnly };
