const announcementService = require('../services/announcementService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const { sendOk } = require('../utils/response');

const listActive = asyncHandler((req, res) => sendOk(res, announcementService.listActive()));

const adminList = asyncHandler((req, res) => sendOk(res, announcementService.adminList()));

const create = asyncHandler((req, res) => {
  const row = announcementService.create({ actor: req.user, ...req.body });
  audit(req, 'announcement.create', row._id, { title: row.title });
  return sendOk(res, row, 201);
});

const update = asyncHandler((req, res) => {
  const row = announcementService.update(req.params.id, req.body);
  audit(req, 'announcement.update', row._id);
  return sendOk(res, row);
});

const remove = asyncHandler((req, res) => {
  const result = announcementService.remove(req.params.id);
  audit(req, 'announcement.delete', req.params.id);
  return sendOk(res, result);
});

module.exports = { listActive, adminList, create, update, remove };
