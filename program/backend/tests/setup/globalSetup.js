// Runs once before all tests: a fresh test database built by the real migrations,
// and an empty uploads folder.
const fs = require('fs');
const { execSync } = require('child_process');
const { backendDir, removeTestDb } = require('./testDb');
const { uploadsDir, removeTestUploads } = require('./testUploads');

module.exports = async () => {
  removeTestDb();
  removeTestUploads();
  fs.mkdirSync(uploadsDir);
  execSync('npx sequelize-cli db:migrate', {
    cwd: backendDir,
    env: { ...process.env, NODE_ENV: 'test' },
    stdio: 'pipe',
  });
};
