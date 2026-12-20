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

/** 4-digit PIN, generated when the library does not supply one. */
function generatePin() {
  return String(crypto.randomInt(0, 10000)).padStart(4, '0');
}

async function hashPin(plain) {
  return bcrypt.hash(String(plain), SALT_ROUNDS);
}

async function registerStudent({ name, rollNo, className, email, password, pin }) {
  const normalisedRoll = String(rollNo).trim().toUpperCase();
  const normalisedClass = String(className).trim();
  const normalisedEmail = email ? String(email).trim().toLowerCase() : null;

  if (await User.findByRollNo(normalisedRoll, normalisedClass)) {
    throw new ApiError(
      409,
      'This roll number is already registered in that class',
      'VALIDATION_ERROR'
    );
  }
  if (normalisedEmail && (await User.findByEmail(normalisedEmail))) {
    throw new ApiError(409, 'This email is already registered', 'VALIDATION_ERROR');
  }

  const library = await Library.primary();
  // The PIN is the student's sign-in secret. If the form does not choose one we
  // generate it and hand it back exactly once, like a librarian would.
  const issuedPin = pin || generatePin();
  const passwordHash = await bcrypt.hash(
    password || crypto.randomBytes(24).toString('hex'),
    SALT_ROUNDS
  );
  const user = await User.create({
    name: String(name).trim(),
    role: 'student',
    email: normalisedEmail,
    rollNo: normalisedRoll,
    className: normalisedClass,
    passwordHash,
    pinHash: await hashPin(issuedPin),
    libraryId: library?._id || null,
    memberId: normalisedRoll,
    strikes: [],
    suspendedUntil: null,
    isApproved: true,
  });

  return { user: User.publicView(user), token: signToken(user), pin: issuedPin };
}

/** Case and extra spaces should not decide whether a member can sign in. */
function sameName(a, b) {
  const normalise = (value) => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  return normalise(a) === normalise(b);
}

/** A single message for every failed student sign-in, so responses cannot confirm
 * whether a roll number exists before a PIN is guessed. */
const ROSTER_DENIED = 'Those sign-in details are not correct. Check your class, roll number, name and PIN.';

/** Student sign-in: class + roll number + name + PIN. */
async function loginWithRoster({ rollNo, className, name, pin }) {
  const user = await User.findByRollNo(rollNo, className);
  if (!user || user.role !== 'student' || !sameName(user.name, name)) {
    throw new ApiError(401, ROSTER_DENIED, 'UNAUTHENTICATED');
  }
  if (!user.pinHash) {
    // Same shape of failure: an account without a PIN must not be distinguishable
    // from a wrong PIN, so the message does not say "no PIN set".
    throw new ApiError(401, ROSTER_DENIED, 'UNAUTHENTICATED');
  }
  const pinMatches = await bcrypt.compare(String(pin), user.pinHash);
  if (!pinMatches) {
    throw new ApiError(401, ROSTER_DENIED, 'UNAUTHENTICATED');
  }
  if (user.isApproved === false) {
    throw new ApiError(403, 'Your account is waiting for librarian approval', 'FORBIDDEN');
  }
  return { user: User.publicView(user), token: signToken(user) };
}

/** Librarian action: issue a fresh PIN and return it once. */
async function resetPin(userId) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, 'Member not found');
  if (user.role !== 'student') {
    throw new ApiError(400, 'PINs are only used by student accounts', 'VALIDATION_ERROR');
  }
  const issuedPin = generatePin();
  const updated = await User.update(userId, { pinHash: await hashPin(issuedPin) });
  return { user: User.publicView(updated), pin: issuedPin };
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

/**
 * One entry point for both sign-in styles:
 *  - students: class + roll number + name (see loginWithRoster)
 *  - staff (and scripts): email + password
 */
async function login(payload) {
  if (payload.rollNo) return loginWithRoster(payload);

  const { email, password } = payload;
  const user = await User.findByEmail(email);

  const matches = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !matches) {
    throw new ApiError(401, 'Invalid credentials', 'UNAUTHENTICATED');
  }
  if (user.isApproved === false) {
    throw new ApiError(403, 'Your account is waiting for librarian approval', 'FORBIDDEN');
  }

  return { user: User.publicView(user), token: signToken(user) };
}

module.exports = {
  registerStudent,
  registerStaff,
  login,
  loginWithRoster,
  resetPin,
  generatePin,
  signToken,
  verifyToken,
};
