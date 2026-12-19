/**
 * A small interpreter for the subset of the MongoDB query language that the
 * SeatSync models use ($eq/$ne/$in/$nin/$gt/$gte/$lt/$lte/$exists/$regex/$all/
 * $size/$not, plus $and/$or/$nor and dotted paths).
 *
 * Why this exists: the models are written once, against Mongo-style filters. The
 * JSON store runs those same filters in memory, and MongoDB runs them natively.
 * That means switching DATA_STORE never changes query semantics, so the test
 * suite exercises the same code paths the Mongo deployment uses.
 */
const REGEX_CACHE = new Map();

function getPath(doc, path) {
  if (doc == null) return undefined;
  if (!path.includes('.')) return doc[path];
  let current = doc;
  for (const key of path.split('.')) {
    if (current == null) return undefined;
    current = current[key];
  }
  return current;
}

function toRegex(pattern, options) {
  const key = `${options || ''}:${pattern}`;
  if (!REGEX_CACHE.has(key)) REGEX_CACHE.set(key, new RegExp(pattern, options || ''));
  return REGEX_CACHE.get(key);
}

/** null and undefined are treated as the same value, like Mongo does. */
function equals(value, expected) {
  if (expected === null || expected === undefined) return value === null || value === undefined;
  if (expected instanceof RegExp) return expected.test(String(value ?? ''));
  if (value instanceof Date || expected instanceof Date) {
    return new Date(value).getTime() === new Date(expected).getTime();
  }
  return value === expected;
}

function compare(a, b) {
  const left = a instanceof Date ? a.getTime() : a;
  const right = b instanceof Date ? b.getTime() : b;
  if (left === right) return 0;
  if (left === null || left === undefined) return -1;
  if (right === null || right === undefined) return 1;
  return left < right ? -1 : 1;
}

function testOperators(value, condition) {
  for (const [op, operand] of Object.entries(condition)) {
    switch (op) {
      case '$eq':
        if (!equals(value, operand)) return false;
        break;
      case '$ne':
        if (equals(value, operand)) return false;
        break;
      case '$in':
        if (!operand.some((candidate) => equals(value, candidate))) return false;
        break;
      case '$nin':
        if (operand.some((candidate) => equals(value, candidate))) return false;
        break;
      case '$gt':
        if (!(compare(value, operand) > 0)) return false;
        break;
      case '$gte':
        if (!(compare(value, operand) >= 0)) return false;
        break;
      case '$lt':
        if (!(compare(value, operand) < 0)) return false;
        break;
      case '$lte':
        if (!(compare(value, operand) <= 0)) return false;
        break;
      case '$exists':
        if ((value !== undefined) !== Boolean(operand)) return false;
        break;
      case '$regex':
        if (!toRegex(operand, condition.$options).test(String(value ?? ''))) return false;
        break;
      case '$options':
        break;
      case '$all':
        if (!Array.isArray(value) || !operand.every((item) => value.some((v) => equals(v, item)))) {
          return false;
        }
        break;
      case '$size':
        if (!Array.isArray(value) || value.length !== operand) return false;
        break;
      case '$not':
        if (matchesCondition(value, operand)) return false;
        break;
      default:
        // Unknown operators never match, so a typo fails loudly instead of
        // silently returning every document.
        return false;
    }
  }
  return true;
}

function matchesCondition(value, condition) {
  if (condition === null || condition === undefined) return equals(value, null);
  if (condition instanceof RegExp) return condition.test(String(value ?? ''));
  if (Array.isArray(condition)) return equals(value, condition);
  if (typeof condition === 'object') {
    const keys = Object.keys(condition);
    if (keys.some((key) => key.startsWith('$'))) return testOperators(value, condition);
  }
  return equals(value, condition);
}

function matches(doc, filter) {
  if (!filter) return true;
  for (const [key, condition] of Object.entries(filter)) {
    if (key === '$and') {
      if (!condition.every((sub) => matches(doc, sub))) return false;
      continue;
    }
    if (key === '$or') {
      if (!condition.some((sub) => matches(doc, sub))) return false;
      continue;
    }
    if (key === '$nor') {
      if (condition.some((sub) => matches(doc, sub))) return false;
      continue;
    }
    if (key === '$not') {
      if (matches(doc, condition)) return false;
      continue;
    }
    if (!matchesCondition(getPath(doc, key), condition)) return false;
  }
  return true;
}

function parseSort(sort) {
  if (!sort) return [];
  if (typeof sort === 'string') return [[sort, 1]];
  if (Array.isArray(sort)) {
    // Accept both [['start', -1]] and Mongo's [{ start: -1 }] shape.
    return sort.flatMap((entry) => (Array.isArray(entry) ? [entry] : Object.entries(entry)));
  }
  return Object.entries(sort);
}

function sortRows(rows, sort) {
  const spec = parseSort(sort);
  if (!spec.length) return rows;
  return rows.slice().sort((left, right) => {
    for (const [field, direction] of spec) {
      const result = compare(getPath(left, field), getPath(right, field));
      if (result !== 0) return result * (direction < 0 ? -1 : 1);
    }
    return 0;
  });
}

function applyOptions(rows, { sort, limit, skip } = {}) {
  let output = sortRows(rows, sort);
  if (skip) output = output.slice(skip);
  if (limit) output = output.slice(0, limit);
  return output;
}

/** Mongo wants a `{ field: 1 | -1 }` object, not the array form. */
function sortToMongo(sort) {
  return parseSort(sort).reduce((acc, [field, direction]) => {
    acc[field] = direction < 0 ? -1 : 1;
    return acc;
  }, {});
}

module.exports = { getPath, matches, sortRows, applyOptions, sortToMongo };
