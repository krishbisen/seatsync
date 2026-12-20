const { z } = require('zod');

const isoDate = z
  .string()
  .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Must be a valid ISO date');

const timeString = z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM');

const openHours = z.object({ open: timeString, close: timeString });

const objectId = z.string().min(6, 'Invalid id');

const registerSchema = z.union([
  z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    rollNo: z.string().trim().min(1, 'Roll number is required').max(30),
    className: z.string().trim().min(1, 'Class is required').max(40),
    email: z.string().trim().toLowerCase().email('Enter a valid email').max(120).optional(),
    // Students sign in with class + roll number + name + a 4-digit PIN.
    pin: z.string().trim().regex(/^\d{4}$/, 'The PIN is 4 digits').optional(),
    password: z.string().min(8).max(72).optional(),
  }),
  z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().email('Enter a valid email'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(72),
    inviteCode: z.string().min(1, 'The librarian invite code is required'),
  }),
]);

/**
 * Sign-in for students: class + roll number + name + the 4-digit PIN the library
 * issued. The PIN is the secret; the other three fields only identify the roster
 * entry, so a classmate's details alone are no longer enough.
 */
const pin = z
  .string()
  .trim()
  .regex(/^\d{4}$/, 'The PIN is 4 digits');

const loginSchema = z.union([
  z.object({
    rollNo: z.string().trim().min(1, 'Roll number is required').max(30),
    className: z.string().trim().min(1, 'Class is required').max(40),
    name: z.string().trim().min(2, 'Name is required').max(80),
    pin,
  }),
  z.object({
    email: z.string().trim().toLowerCase().email('Enter your email address').max(120),
    password: z.string().min(1, 'Password is required'),
  }),
]);

const floorSchema = z.object({
  name: z.string().trim().min(2, 'Floor name is required').max(60),
  gridRows: z.coerce.number().int().min(1).max(30),
  gridCols: z.coerce.number().int().min(1).max(30),
  order: z.coerce.number().int().min(0).optional(),
});

const floorUpdateSchema = floorSchema.partial();

const cellSchema = z.object({
  x: z.coerce.number().int().min(0).max(29),
  y: z.coerce.number().int().min(0).max(29),
  h: z.coerce.number().int().min(1).max(30).optional(),
});

const layoutSchema = z.object({
  gridRows: z.coerce.number().int().min(1).max(30),
  gridCols: z.coerce.number().int().min(1).max(30),
  layout: z
    .object({
      tables: z.array(cellSchema).max(400).optional(),
      walls: z.array(cellSchema).max(400).optional(),
      doors: z.array(cellSchema).max(100).optional(),
    })
    .optional(),
  seats: z
    .array(
      z.object({
        id: z.string().min(6).optional(),
        label: z.string().trim().min(1).max(20),
        x: z.coerce.number().int().min(0),
        y: z.coerce.number().int().min(0),
        zoneId: objectId,
        isBlocked: z.coerce.boolean().optional(),
        features: z.array(z.string().max(20)).max(10).optional(),
      })
    )
    .default([]),
});

const zoneRulesSchema = z.object({
  maxDurationMins: z.coerce.number().int().min(15).max(720).optional(),
  minDurationMins: z.coerce.number().int().min(15).max(480).optional(),
  requiresApproval: z.coerce.boolean().optional(),
  allowedRoles: z.array(z.enum(['student', 'librarian', 'admin'])).optional(),
  openHours: openHours.optional(),
  graceMinutes: z.coerce.number().int().min(0).max(120).optional(),
});

const zoneSchema = z.object({
  floorId: objectId,
  name: z.string().trim().min(2).max(60),
  type: z.enum([
    'reading_hall',
    'silent_zone',
    'group_room',
    'incubation',
    'computer_lab',
    'custom',
  ]),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #38bdf8')
    .optional(),
  bookingMode: z.enum(['seat', 'room', 'none']).optional(),
  capacity: z.coerce.number().int().min(1).max(100).nullable().optional(),
  rules: zoneRulesSchema.optional(),
});

const zoneUpdateSchema = zoneSchema.partial();

const seatSchema = z.object({
  floorId: objectId,
  zoneId: objectId,
  label: z.string().trim().min(1).max(20),
  x: z.coerce.number().int().min(0),
  y: z.coerce.number().int().min(0),
  rotation: z.coerce.number().int().min(0).max(360).optional(),
  features: z.array(z.string()).optional(),
  isBlocked: z.coerce.boolean().optional(),
});

const seatUpdateSchema = seatSchema.partial();

const bulkSeatSchema = z.object({
  floorId: objectId,
  zoneId: objectId,
  rows: z.coerce.number().int().min(1).max(20),
  cols: z.coerce.number().int().min(1).max(20),
  startRow: z.coerce.number().int().min(0).default(0),
  startCol: z.coerce.number().int().min(0).default(0),
  prefix: z.string().trim().max(10).optional(),
  features: z.array(z.string()).optional(),
});

const bookingCreateSchema = z
  .object({
    resourceType: z.enum(['seat', 'room']).default('seat'),
    resourceId: objectId,
    start: isoDate,
    end: isoDate,
    tzOffset: z.coerce.number().int().min(-840).max(840).default(0),
    attendees: z.array(z.string()).max(50).optional(),
  })
  .refine((data) => new Date(data.end) > new Date(data.start), {
    message: 'End time must be after start time',
    path: ['end'],
  });

const bookingExtendSchema = z.object({
  end: isoDate,
  tzOffset: z.coerce.number().int().min(-840).max(840).default(0),
});

const cancelSchema = z.object({ reason: z.string().max(200).optional() });

const availabilityQuerySchema = z.object({
  floorId: objectId.optional(),
  zoneId: objectId.optional(),
  start: isoDate,
  end: isoDate,
});

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().max(200).optional(),
  timezone: z.string().trim().min(3).max(64).optional(),
  openHours: openHours.optional(),
  settings: z
    .object({
      maxHoursPerDay: z.coerce.number().min(0.5).max(24).optional(),
      maxBookingsPerDay: z.coerce.number().int().min(1).max(20).optional(),
      maxDurationMins: z.coerce.number().int().min(15).max(720).optional(),
      minDurationMins: z.coerce.number().int().min(15).max(480).optional(),
      graceMinutes: z.coerce.number().int().min(0).max(120).optional(),
      strikeLimit: z.coerce.number().int().min(1).max(10).optional(),
      suspensionHours: z.coerce.number().int().min(1).max(720).optional(),
      strikeWindowDays: z.coerce.number().int().min(1).max(365).optional(),
      maxAdvanceDays: z.coerce.number().int().min(1).max(365).optional(),
      maxActiveBookings: z.coerce.number().int().min(1).max(20).optional(),
      lateCancelMins: z.coerce.number().int().min(0).max(240).optional(),
      openHours: openHours.optional(),
      examMode: z
        .object({
          enabled: z.coerce.boolean().optional(),
          maxDurationMins: z.coerce.number().int().min(15).max(720).optional(),
          maxHoursPerDay: z.coerce.number().min(0.5).max(24).optional(),
        })
        .optional(),
    })
    .optional(),
});

const suspendSchema = z.object({ hours: z.coerce.number().int().min(1).max(720).default(24) });

const announcementSchema = z.object({
  title: z.string().trim().min(3, 'Give the update a title').max(120),
  body: z.string().trim().min(3, 'Write the update body').max(2000),
  pinned: z.coerce.boolean().optional(),
  expiresAt: isoDate.nullable().optional(),
});

const announcementUpdateSchema = announcementSchema.partial();

const accessRequestSchema = z.object({
  zoneId: objectId,
  reason: z.string().trim().max(300).optional(),
});

const accessDecisionSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(300).optional(),
});

module.exports = {
  registerSchema,
  loginSchema,
  floorSchema,
  floorUpdateSchema,
  layoutSchema,
  zoneSchema,
  zoneUpdateSchema,
  seatSchema,
  seatUpdateSchema,
  bulkSeatSchema,
  bookingCreateSchema,
  bookingExtendSchema,
  cancelSchema,
  availabilityQuerySchema,
  settingsSchema,
  suspendSchema,
  accessRequestSchema,
  accessDecisionSchema,
  announcementSchema,
  announcementUpdateSchema,
};
