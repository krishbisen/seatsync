const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Library = require('../models/Library');
const ApiError = require('../utils/ApiError');

const SALT_ROUNDS = 10;
const JWT_ISSUER = 'seatsync';
// Compared against when the email is unknown so login latency does not reveal
// whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('seatsync-timing-placeholder', SALT_ROUNDS);

function safeEqual(a, b) {
  const left = Buffer.from(String(a ?? ''));
  const right = Buffer.from(String(b ?? ''));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function signToken(user) {
  return jwt.sign({ sub: user._id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
    algorithm: 'HS256',
    issuer: JWT_ISSUER,
  });
}

function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
  });
}

/** Highest existing number + 1, so deletions can never cause a collision. */
function nextMemberId() {
  const highest = User.collection.find().reduce((max, user) => {
    const digits = Number.parseInt(String(user.memberId || '').replace(/[^0-9]/g, ''), 10);
    return Number.isNaN(digits) ? max : Math.max(max, digits);
  }, 1000);
  return `SS-${highest + 1}`;
}

async function register({ name, email, password, role = 'student', inviteCode }) {
  const normalisedEmail = String(email).trim().toLowerCase();
  if (User.findByEmail(normalisedEmail)) {
    throw new ApiError(409, 'Registration could not be completed with those details', 'VALIDATION_ERROR');
  }

  let finalRole = 'student';
  if (role === 'librarian' || role === 'admin') {
    if (!safeEqual(inviteCode, env.librarianInviteCode)) {
      throw new ApiError(
        403,
        'A valid librarian invite code is required to create a staff account',
        'FORBIDDEN'
      );
    }
    finalRole = 'librarian';
  }

  const library = Library.primary();
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = User.create({
    name: String(name).trim(),
    email: normalisedEmail,
    passwordHash,
    role: finalRole,
    libraryId: library?._id || null,
    memberId: nextMemberId(),
    strikes: [],
    suspendedUntil: null,
    // The invite code is the gate for staff, so every accepted account is active.
    isApproved: true,
  });

  return { user: User.publicView(user), token: signToken(user) };
}

async function login({ email, password }) {
  const user = User.findByEmail(email);
  const matches = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !matches) {
    throw new ApiError(401, 'Invalid email or password', 'UNAUTHENTICATED');
  }
  if (user.isApproved === false) {
    throw new ApiError(403, 'Your account is waiting for librarian approval', 'FORBIDDEN');
  }

  return { user: User.publicView(user), token: signToken(user) };
}

module.exports = { register, login, signToken, verifyToken };
