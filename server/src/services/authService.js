const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Library = require('../models/Library');
const ApiError = require('../utils/ApiError');

const SALT_ROUNDS = 10;
const JWT_ISSUER = 'seatsync';
// Compared against when the account is unknown so login latency does not reveal
// whether the account exists.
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
async function nextMemberId() {
  const rows = await User.list();
  const highest = rows.reduce((max, user) => {
    const digits = Number.parseInt(String(user.memberId || '').replace(/[^0-9]/g, ''), 10);
    return Number.isNaN(digits) ? max : Math.max(max, digits);
  }, 1000);
  return `SS-${highest + 1}`;
}

async function registerStudent({ name, rollNo, className, password }) {
  const normalisedRoll = String(rollNo).trim().toUpperCase();
  const normalisedClass = String(className).trim();

  if (await User.findByRollNo(normalisedRoll, normalisedClass)) {
    throw new ApiError(409, 'This roll number is already registered in that class', 'VALIDATION_ERROR');
  }

  const library = await Library.primary();
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({
    name: String(name).trim(),
    role: 'student',
    rollNo: normalisedRoll,
    className: normalisedClass,
    email: null,
    passwordHash,
    libraryId: library?._id || null,
    memberId: normalisedRoll,
    strikes: [],
    suspendedUntil: null,
    isApproved: true,
  });

  return { user: User.publicView(user), token: signToken(user) };
}

async function registerStaff({ name, email, password, inviteCode }) {
  const normalisedEmail = String(email).trim().toLowerCase();
  if (!safeEqual(inviteCode, env.librarianInviteCode)) {
    throw new ApiError(
      403,
      'A valid librarian invite code is required to create a staff account',
      'FORBIDDEN'
    );
  }
  if (await User.findByEmail(normalisedEmail)) {
    throw new ApiError(409, 'Registration could not be completed with those details', 'VALIDATION_ERROR');
  }

  const library = await Library.primary();
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({
    name: String(name).trim(),
    email: normalisedEmail,
    role: 'librarian',
    passwordHash,
    libraryId: library?._id || null,
    memberId: await nextMemberId(),
    strikes: [],
    suspendedUntil: null,
    isApproved: true,
  });

  return { user: User.publicView(user), token: signToken(user) };
}

async function login({ email, rollNo, className, password }) {
  const user =
    email != null
      ? await User.findByEmail(email)
      : await User.findByRollNo(String(rollNo || '').trim(), String(className || '').trim());

  const matches = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !matches) {
    throw new ApiError(401, 'Invalid credentials', 'UNAUTHENTICATED');
  }
  if (user.isApproved === false) {
    throw new ApiError(403, 'Your account is waiting for librarian approval', 'FORBIDDEN');
  }

  return { user: User.publicView(user), token: signToken(user) };
}

module.exports = { registerStudent, registerStaff, login, signToken, verifyToken };
