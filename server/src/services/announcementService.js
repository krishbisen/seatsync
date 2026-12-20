const Announcement = require('../models/Announcement');
const ApiError = require('../utils/ApiError');

const EDITABLE = ['title', 'body', 'pinned', 'expiresAt'];

/**
 * Ready-made notices the librarian can pick, edit and publish from the Updates
 * page. They are suggestions, never auto-posted: nothing reaches students until
 * a staff member presses Publish.
 */
const SUGGESTIONS = [
  {
    id: 'exam-hours',
    tag: 'Exams',
    title: 'Extended hours during exams',
    body: 'The reading hall and silent zone stay open until 11:00 PM for the next two weeks. Please carry your ID card — entry after 9:00 PM is through the east gate. Group discussion rooms are limited to two hours per member.',
    pinned: true,
  },
  {
    id: 'maintenance',
    tag: 'Maintenance',
    title: 'Seat maintenance on the ground floor',
    body: 'Seats A-08 to A-12 on the ground floor are blocked for repairs today. Please choose another seat on the map; the block will be removed as soon as the work is finished.',
    pinned: false,
  },
  {
    id: 'silent-zone',
    tag: 'Rules',
    title: 'Silent zone reminders',
    body: 'Phones must be on silent and calls taken outside the zone. Seats left unattended for more than 10 minutes past the start time are released, so please check in from the app when you arrive.',
    pinned: false,
  },
  {
    id: 'new-lab',
    tag: 'New seats',
    title: 'New computer lab seats are bookable',
    body: 'Ten additional seats in the Computer Lab are now available. Sessions are capped at two hours per member and the zone opens at 07:00.',
    pinned: false,
  },
  {
    id: 'holiday',
    tag: 'Holiday',
    title: 'Library closed for the college holiday',
    body: 'The library will remain closed on the announced holiday. Existing bookings for that day have been cancelled without a strike, so no action is needed from your side.',
    pinned: true,
  },
  {
    id: 'placement-drive',
    tag: 'Event',
    title: 'Placement drive — quiet hours',
    body: 'The incubation centre is reserved for the placement drive from 10:00 AM to 4:00 PM. Please use the first floor reading hall during those hours if you need a quiet seat.',
    pinned: false,
  },
];

function suggestions() {
  return SUGGESTIONS;
}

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

module.exports = { create, listActive, adminList, update, remove, suggestions };
