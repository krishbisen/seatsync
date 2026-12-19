const asyncHandler = require('../utils/asyncHandler');
const { sendOk } = require('../utils/response');
const authService = require('../services/authService');
const strikeService = require('../services/strikeService');
const User = require('../models/User');

const register = asyncHandler(async (req, res) => {
  const result = req.body.rollNo
    ? await authService.registerStudent(req.body)
    : await authService.registerStaff(req.body);
  return sendOk(res, result, 201);
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  return sendOk(res, result);
});

const me = asyncHandler(async (req, res) => {
  const strikes = strikeService.activeStrikes(req.user);
  return sendOk(res, {
    user: { ...User.publicView(req.user), activeStrikes: strikes.length },
  });
});

module.exports = { register, login, me };
