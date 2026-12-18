const layoutService = require('../services/layoutService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const { sendOk } = require('../utils/response');

const getLibrary = asyncHandler((req, res) => sendOk(res, layoutService.getLibrary()));

const updateLibrary = asyncHandler((req, res) => {
  const library = layoutService.updateLibrary(req.body);
  audit(req, 'library.update', library._id, req.body);
  return sendOk(res, library);
});

const listFloors = asyncHandler((req, res) => sendOk(res, layoutService.listFloors()));

const createFloor = asyncHandler((req, res) => {
  const floor = layoutService.createFloor(req.body);
  audit(req, 'floor.create', floor._id, req.body);
  return sendOk(res, floor, 201);
});

const updateFloor = asyncHandler((req, res) => {
  const floor = layoutService.updateFloor(req.params.id, req.body);
  audit(req, 'floor.update', floor._id, req.body);
  return sendOk(res, floor);
});

const deleteFloor = asyncHandler((req, res) => {
  const result = layoutService.deleteFloor(req.params.id);
  audit(req, 'floor.delete', req.params.id);
  return sendOk(res, result);
});

const saveLayout = asyncHandler((req, res) => {
  const result = layoutService.saveLayout(req.params.id, req.body);
  audit(req, 'floor.layout.save', req.params.id, {
    created: result.created,
    updated: result.updated,
    skipped: result.skipped,
  });
  return sendOk(res, result);
});

const listZones = asyncHandler((req, res) =>
  sendOk(res, layoutService.listZones(req.query.floorId))
);

const createZone = asyncHandler((req, res) => {
  const zone = layoutService.createZone(req.body);
  audit(req, 'zone.create', zone._id, { name: zone.name });
  return sendOk(res, zone, 201);
});

const updateZone = asyncHandler((req, res) => {
  const zone = layoutService.updateZone(req.params.id, req.body);
  audit(req, 'zone.update', zone._id, req.body);
  return sendOk(res, zone);
});

const deleteZone = asyncHandler((req, res) => {
  const result = layoutService.deleteZone(req.params.id);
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
