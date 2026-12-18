const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { verifyToken } = require('../services/authService');
const strikeService = require('../services/strikeService');

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function loadUserFromToken(token) {
  const payload = verifyToken(token);
  const user = User.findById(payload.sub);
  if (!user) throw new ApiError(401, 'Account no longer exists', 'UNAUTHENTICATED');
  strikeService.assertNotSuspended(user);
  return user;
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) return next(new ApiError(401, 'Authentication required', 'UNAUTHENTICATED'));
  try {
    req.user = loadUserFromToken(token);
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      return next(new ApiError(401, 'Invalid or expired token', 'UNAUTHENTICATED'));
    }
    return next(err);
  }
}

/** Public endpoints that personalise their response can use this. */
function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    req.user = loadUserFromToken(token);
  } catch (err) {
    req.user = null;
  }
  return next();
}

module.exports = { requireAuth, optionalAuth, extractToken };
