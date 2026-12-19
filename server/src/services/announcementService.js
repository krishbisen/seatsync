const Announcement = require('../models/Announcement');
const ApiError = require('../utils/ApiError');

function create({ actor, title, body, pinned = false, expiresAt = null }) {
  return Announcement.create({
    title: String(title).trim(),
    body: String(body).trim(),
    pinned: Boolean(pinned),
    expiresAt: expiresAt || null,
    authorId: actor._id,
    authorName: actor.name,
  });
}

function listActive() {
  return Announcement.active();
}

function adminList() {
  return Announcement.list();
}

function update(id, patch) {
  const existing = Announcement.findById(id);
  if (!existing) throw new ApiError(404, 'Update not found');
  const allowed = {};
  for (const key of ['title', 'body', 'pinned', 'expiresAt']) {
    if (patch[key] !== undefined) allowed[key] = patch[key];
  }
  return Announcement.update(id, allowed);
}

function remove(id) {
  const existing = Announcement.findById(id);
  if (!existing) throw new ApiError(404, 'Update not found');
  Announcement.remove(id);
  return { deleted: true };
}

module.exports = { create, listActive, adminList, update, remove };
