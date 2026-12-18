const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Library = require('../models/Library');
const ApiError = require('../utils/ApiError');

const SALT_ROUNDS = 10;

function signToken(user) {
  return jwt.sign({ sub: user._id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

function nextMemberId() {
  const total = User.collection.count();
  return `SS-${String(1001 + total)}`;
}

async function register({ name, email, password, role = 'student', inviteCode }) {
  const normalisedEmail = String(email).trim().toLowerCase();
  if (User.findByEmail(normalisedEmail)) {
    throw new ApiError(409, 'An account with this email already exists', 'VALIDATION_ERROR');
  }

  let finalRole = 'student';
  if (role === 'librarian' || role === 'admin') {
    if (inviteCode !== env.librarianInviteCode) {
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
    isApproved: finalRole === 'student',
  });

  return { user: User.publicView(user), token: signToken(user) };
}

async function login({ email, password }) {
  const user = User.findByEmail(email);
  if (!user) throw new ApiError(401, 'Invalid email or password', 'UNAUTHENTICATED');

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) throw new ApiError(401, 'Invalid email or password', 'UNAUTHENTICATED');

  return { user: User.publicView(user), token: signToken(user) };
}

module.exports = { register, login, signToken, verifyToken };
