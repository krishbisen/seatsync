const { ZodError } = require('zod');
const { friendlyMessage } = require('../utils/zodMessage');

function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Zod 4 throws a $ZodError whose prototype does not always match the exported
  // class, so check the name as well as instanceof.
  const isZodError = err instanceof ZodError || err?.name === 'ZodError';
  if (isZodError && Array.isArray(err.issues)) {
    return res.status(400).json({
      success: false,
      message: friendlyMessage(err),
      code: 'VALIDATION_ERROR',
      issues: err.issues,
    });
  }

  if (err.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json({ success: false, message: 'Request body is not valid JSON', code: 'VALIDATION_ERROR' });
  }

  // A unique index (email, seat label, booking bucket) rejected the write.
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0];
    const label = field === 'bucketStart' ? 'that time slot' : field || 'that value';
    return res.status(409).json({
      success: false,
      message: `This is already taken: ${label}`,
      code: 'BOOKING_CONFLICT',
    });
  }

  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('[api:error]', err);

  return res.status(status).json({
    success: false,
    message: status >= 500 ? 'Internal server error' : err.message,
    code: err.code || 'INTERNAL_ERROR',
  });
}

module.exports = { notFound, errorHandler };
