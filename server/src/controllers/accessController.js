const accessService = require('../services/accessService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const { sendOk } = require('../utils/response');

const requestAccess = asyncHandler(async (req, res) => {
  const request = await accessService.requestAccess({
    user: req.user,
    zoneId: req.body.zoneId,
    reason: req.body.reason,
  });
  audit(req, 'access.request', request._id, { zoneId: request.zoneId });
  return sendOk(res, request, 201);
});

const listMine = asyncHandler(async (req, res) =>
  sendOk(res, await accessService.listMine(req.user._id))
);

const adminList = asyncHandler(async (req, res) =>
  sendOk(res, await accessService.adminList({ status: req.query.status }))
);

const decide = asyncHandler(async (req, res) => {
  const request = await accessService.decide({
    requestId: req.params.id,
    actor: req.user,
    status: req.body.status,
    note: req.body.note,
  });
  audit(req, `access.${req.body.status}`, request._id, { zoneId: request.zoneId });
  return sendOk(res, request);
});

module.exports = { requestAccess, listMine, adminList, decide };
