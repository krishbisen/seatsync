const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');

/**
 * validate(schema, 'body' | 'query' | 'params')
 * Replaces the request section with parsed data so controllers only ever see
 * coerced, type-safe values.
 */
const validate = (schema, source = 'body') => (req, res, next) => {
  try {
    req[source] = schema.parse(req[source] || {});
    next();
  } catch (err) {
    if (err instanceof ZodError) {
      return next(
        new ApiError(400, err.issues[0]?.message || 'Validation failed', 'VALIDATION_ERROR')
      );
    }
    return next(err);
  }
};

module.exports = validate;
