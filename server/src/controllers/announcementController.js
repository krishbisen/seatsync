const announcementService = require('../services/announcementService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const { sendOk } = require('../utils/response');

const listActive = asyncHandler(async (req, res) =>
  sendOk(res, await announcementService.listActive())
);

const adminList = asyncHandler(async (req, res) =>
  sendOk(res, await announcementService.adminList())
);

const create = asyncHandler(async (req, res) => {
  const row = await announcementService.create({ actor: req.user, ...req.body });
  audit(req, 'announcement.create', row._id, { title: row.title });
  return sendOk(res, row, 201);
});

const update = asyncHandler(async (req, res) => {
  const row = await announcementService.update(req.params.id, req.body);
  audit(req, 'announcement.update', row._id);
  return sendOk(res, row);
});

const remove = asyncHandler(async (req, res) => {
  const result = await announcementService.remove(req.params.id);
  audit(req, 'announcement.delete', req.params.id);
  return sendOk(res, result);
});

const listSuggestions = asyncHandler(async (req, res) =>
  sendOk(res, announcementService.suggestions())
);

module.exports = { listActive, adminList, listSuggestions, create, update, remove };
