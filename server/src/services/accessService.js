const AccessRequest = require('../models/AccessRequest');
const Zone = require('../models/Zone');
const Floor = require('../models/Floor');
const ApiError = require('../utils/ApiError');

function requestAccess({ user, zoneId, reason = '' }) {
  const zone = Zone.findById(zoneId);
  if (!zone) throw new ApiError(404, 'Zone not found');
  if (!zone.rules?.requiresApproval) {
    throw new ApiError(400, 'This zone does not require approval');
  }
  if (AccessRequest.findApprovedFor(user._id, zoneId)) {
    throw new ApiError(409, 'You already have access to this zone', 'BOOKING_CONFLICT');
  }
  if (AccessRequest.findPendingFor(user._id, zoneId)) {
    throw new ApiError(409, 'Your request is already waiting for review', 'BOOKING_CONFLICT');
  }

  return AccessRequest.create({
    userId: user._id,
    userName: user.name,
    userEmail: user.email,
    memberId: user.memberId,
    zoneId: zone._id,
    zoneName: zone.name,
    floorId: zone.floorId,
    reason: reason || null,
    status: 'pending',
    reviewedBy: null,
    reviewedAt: null,
    note: null,
  });
}

function listMine(userId) {
  return AccessRequest.listByUser(userId).map((request) => ({
    ...request,
    floorName: Floor.findById(request.floorId)?.name || null,
  }));
}

function adminList({ status } = {}) {
  const rows = status ? AccessRequest.collection.find((r) => r.status === status) : AccessRequest.listAll();
  return rows.map((request) => ({
    ...request,
    floorName: Floor.findById(request.floorId)?.name || null,
  }));
}

function decide({ requestId, actor, status, note = '' }) {
  if (!['approved', 'rejected'].includes(status)) {
    throw new ApiError(400, 'Decision must be approved or rejected');
  }
  const request = AccessRequest.findById(requestId);
  if (!request) throw new ApiError(404, 'Access request not found');
  if (request.status !== 'pending') {
    throw new ApiError(409, `This request was already ${request.status}`, 'BOOKING_CONFLICT');
  }

  return AccessRequest.update(requestId, {
    status,
    note: note || null,
    reviewedBy: actor._id,
    reviewerName: actor.name,
    reviewedAt: new Date().toISOString(),
  });
}

module.exports = { requestAccess, listMine, adminList, decide };
