const fs = require('fs');
const os = require('os');
const path = require('path');

// Every test file gets its own throwaway JSON store directory.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seatsync-test-'));
process.env.NODE_ENV = 'test';
// Tests always run on the in-memory/file store: no MongoDB needed in CI, and the
// same models, filters and unique constraints are exercised.
process.env.DATA_STORE = 'json';
delete process.env.MONGO_URI;
process.env.DATA_DIR = dir;
process.env.JWT_SECRET = 'seatsync_test_secret';
process.env.AUTO_RELEASE_INTERVAL_MS = '3600000';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.LIBRARIAN_INVITE_CODE = 'SEATSYNC-LIB';
