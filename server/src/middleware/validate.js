const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');
const { friendlyMessage } = require('../utils/zodMessage');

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
    if (err instanceof ZodError || err?.name === 'ZodError') {
      return next(new ApiError(400, friendlyMessage(err), 'VALIDATION_ERROR'));
    }
    return next(err);
  }
};

module.exports = validate;
