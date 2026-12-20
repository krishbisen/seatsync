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

async function registerStudent({ name, email, className, password }) {
  const normalisedEmail = String(email).trim().toLowerCase();
  const localPart = normalisedEmail.split('@')[0];
  // The college email is the identity, so the roll number is derived from it.
  const rollNo = localPart.toUpperCase();
  const normalisedClass = className ? String(className).trim() : null;

  if (await User.findByEmail(normalisedEmail)) {
    throw new ApiError(409, 'This college email is already registered', 'VALIDATION_ERROR');
  }

  const library = await Library.primary();
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({
    name: String(name).trim(),
    role: 'student',
    email: normalisedEmail,
    rollNo,
    className: normalisedClass,
    passwordHash,
    libraryId: library?._id || null,
    memberId: rollNo,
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

/** "library.head" -> "Library Head", for accounts created from an email address. */
function nameFromEmail(email) {
  const local = String(email).split('@')[0];
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * One sign-in path for everyone.
 *
 * Students and existing staff sign in with email + password. A staff member who
 * has never signed in can pass the librarian invite code instead of an account:
 * the first successful use creates their librarian account, later uses just
 * verify the code alongside the password.
 */
async function login({ email, password, inviteCode }) {
  const normalisedEmail = String(email).trim().toLowerCase();
  let user = await User.findByEmail(normalisedEmail);

  if (inviteCode) {
    if (!safeEqual(inviteCode, env.librarianInviteCode)) {
      throw new ApiError(403, 'That librarian invite code is not valid', 'FORBIDDEN');
    }
    if (!user) {
      const library = await Library.primary();
      const created = await User.create({
        name: nameFromEmail(normalisedEmail),
        email: normalisedEmail,
        role: 'librarian',
        passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
        libraryId: library?._id || null,
        memberId: await nextMemberId(),
        strikes: [],
        suspendedUntil: null,
        isApproved: true,
      });
      return { user: User.publicView(created), token: signToken(created), createdWithCode: true };
    }
    if (user.role === 'student') {
      throw new ApiError(
        403,
        'That email belongs to a student account; the invite code is for library staff',
        'FORBIDDEN'
      );
    }
  }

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
