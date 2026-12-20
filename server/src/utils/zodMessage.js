/**
 * Turn a Zod error into a sentence a student can act on.
 *
 * Zod 4 reports union failures as `invalid_union` with a generic "Invalid input",
 * so the useful detail lives in the nested branch issues.
 */
const LABELS = {
  rollNo: 'Roll number',
  name: 'Full name',
  className: 'Class',
  email: 'Email',
  password: 'Password',
  pin: 'PIN',
  inviteCode: 'Invite code',
  resourceId: 'Seat',
  resourceType: 'Resource type',
  start: 'Start time',
  end: 'End time',
  zoneId: 'Zone',
  floorId: 'Floor',
  title: 'Title',
  body: 'Message',
  hours: 'Hours',
  status: 'Status',
};

function friendlyMessage(error) {
  const issues = error?.issues || [];

  // A union (student roster vs staff email) reports one branch per shape. Pick the
  // branch with the fewest problems: that is almost always the form the caller meant.
  const union = issues.find((issue) => issue.code === 'invalid_union' && issue.errors?.length);
  const relevant = union
    ? [...union.errors].sort((a, b) => a.length - b.length)[0]
    : issues;

  const fields = new Set();
  const walk = (issue) => {
    if (!issue) return;
    if (issue.code === 'invalid_union') {
      (issue.errors || []).flat().forEach(walk);
      return;
    }
    if (issue.code === 'invalid_type' && Array.isArray(issue.path) && issue.path.length) {
      fields.add(issue.path[0]);
    }
  };
  relevant.forEach(walk);

  if (fields.size) {
    return `Please fill in: ${[...fields].map((field) => LABELS[field] || field).join(', ')}`;
  }

  const specific = relevant.find((issue) => issue.message && issue.message !== 'Invalid input');
  return specific?.message || 'Validation failed';
}

module.exports = { friendlyMessage };
