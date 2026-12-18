const { ZodError } = require('zod');

function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: err.issues[0]?.message || 'Validation failed',
      code: 'VALIDATION_ERROR',
      issues: err.issues,
    });
  }

  if (err.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json({ success: false, message: 'Request body is not valid JSON', code: 'VALIDATION_ERROR' });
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
