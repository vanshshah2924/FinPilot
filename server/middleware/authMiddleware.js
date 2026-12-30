
const jwt = require("jsonwebtoken");

const authMiddleware = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    // Debug: inspect the decoded payload (never log the token)
    console.log("========== JWT DEBUG ==========");
    console.log("Decoded JWT:", decoded);
    console.log("JWT userId:", decoded.userId);
    console.log("JWT id:", decoded.id);
    console.log("JWT _id:", decoded._id);

    req.user = {
      userId: decoded.userId || decoded.id || decoded._id,
    };

    console.log("Final req.user:", req.user);
    console.log("================================");

    if (!req.user.userId) {
      return res.status(401).json({
        success: false,
        message: "User ID missing from authentication token",
      });
    }

    next();
  } catch (error) {
    console.error("Auth Middleware Error:", error.message);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

module.exports = authMiddleware;
