// The key the login tokens are signed and checked with (app.js, socket/index.js).
// Without JWT_SECRET anyone could forge a token with the publicly known fallback,
// so in production the server refuses to start instead of using it.
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production.');
}

module.exports = process.env.JWT_SECRET || 'secret';
