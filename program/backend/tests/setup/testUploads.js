// The tests' own uploads folder (UPLOADS_DIR), emptied before and after a test run.
const fs = require('fs');
const os = require('os');
const path = require('path');

const uploadsDir = path.join(os.tmpdir(), 'romi-test-uploads');

/**
 * Deletes the test uploads folder with everything in it.
 */
function removeTestUploads() {
  fs.rmSync(uploadsDir, { recursive: true, force: true });
}

module.exports = { uploadsDir, removeTestUploads };
