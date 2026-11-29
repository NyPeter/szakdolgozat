const path = require('path');

// The tests set UPLOADS_DIR to their own folder, so they never delete real avatars.
module.exports = process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads');
