// Runs once after all tests.
const { removeTestDb } = require('./testDb');
const { removeTestUploads } = require('./testUploads');

module.exports = async () => {
  removeTestDb();
  removeTestUploads();
};
