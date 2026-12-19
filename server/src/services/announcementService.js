const Announcement = require('../models/Announcement');
const ApiError = require('../utils/ApiError');

const EDITABLE = ['title', 'body', 'pinned', 'expiresAt'];

async function create({ actor, title, body, pinned = false, expiresAt = null }) {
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

async function update(id, patch) {
  const existing = await Announcement.findById(id);
  if (!existing) throw new ApiError(404, 'Update not found');
  const allowed = {};
  for (const key of EDITABLE) {
    if (patch[key] !== undefined) allowed[key] = patch[key];
  }
  return Announcement.update(id, allowed);
}

async function remove(id) {
  const existing = await Announcement.findById(id);
  if (!existing) throw new ApiError(404, 'Update not found');
  await Announcement.remove(id);
  return { deleted: true };
}

module.exports = { create, listActive, adminList, update, remove };
