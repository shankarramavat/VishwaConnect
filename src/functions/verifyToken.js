const jwt = require("jsonwebtoken");

/**
 * Express middleware to verify a JWT passed in the `auth-token` header.
 */
function verifyToken(req, res, next) {
  const token = req.header("auth-token");
  if (!token) {
    return res.status(401).send("Access Denied");
  }

  try {
    const secret = process.env.JWT_SECRET || "Mylittlesecret";
    req.user = jwt.verify(token, secret);
    return next();
  } catch (err) {
    return res.status(400).send("Invalid Token");
  }
}

module.exports = verifyToken;
