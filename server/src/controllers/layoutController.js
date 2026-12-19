const layoutService = require('../services/layoutService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const { sendOk } = require('../utils/response');

const getLibrary = asyncHandler(async (req, res) => sendOk(res, await layoutService.getLibrary()));

const updateLibrary = asyncHandler(async (req, res) => {
  const library = await layoutService.updateLibrary(req.body);
  audit(req, 'library.update', library._id, req.body);
  return sendOk(res, library);
});

const listFloors = asyncHandler(async (req, res) => sendOk(res, await layoutService.listFloors()));

const createFloor = asyncHandler(async (req, res) => {
  const floor = await layoutService.createFloor(req.body);
  audit(req, 'floor.create', floor._id, req.body);
  return sendOk(res, floor, 201);
});

const updateFloor = asyncHandler(async (req, res) => {
  const floor = await layoutService.updateFloor(req.params.id, req.body);
  audit(req, 'floor.update', floor._id, req.body);
  return sendOk(res, floor);
});

const deleteFloor = asyncHandler(async (req, res) => {
  const result = await layoutService.deleteFloor(req.params.id);
  audit(req, 'floor.delete', req.params.id);
  return sendOk(res, result);
});

const saveLayout = asyncHandler(async (req, res) => {
  const result = await layoutService.saveLayout(req.params.id, req.body);
  audit(req, 'floor.layout.save', req.params.id, {
    created: result.created,
    updated: result.updated,
    skipped: result.skipped,
  });
  return sendOk(res, result);
});

const listZones = asyncHandler(async (req, res) =>
  sendOk(res, await layoutService.listZones(req.query.floorId))
);

const createZone = asyncHandler(async (req, res) => {
  const zone = await layoutService.createZone(req.body);
  audit(req, 'zone.create', zone._id, { name: zone.name });
  return sendOk(res, zone, 201);
});

const updateZone = asyncHandler(async (req, res) => {
  const zone = await layoutService.updateZone(req.params.id, req.body);
  audit(req, 'zone.update', zone._id, req.body);
  return sendOk(res, zone);
});

const deleteZone = asyncHandler(async (req, res) => {
  const result = await layoutService.deleteZone(req.params.id);
  audit(req, 'zone.delete', req.params.id);
  return sendOk(res, result);
});

module.exports = {
  getLibrary,
  updateLibrary,
  listFloors,
  createFloor,
  updateFloor,
  deleteFloor,
  saveLayout,
  listZones,
  createZone,
  updateZone,
  deleteZone,
};
