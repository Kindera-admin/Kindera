import mongoose from 'mongoose';

// One-time links sent by email: email verification and password reset.
// Only a SHA-256 hash of the token is stored, so a database leak cannot be used to click a link.
const authTokenSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['verify_email', 'reset_password'], required: true },
  tokenHash: { type: String, required: true, unique: true },
  // The address a verification link was sent to; it must still be the user's email when clicked.
  email: { type: String, default: null },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
  // Kept a day after creation so recent sends can be counted for rate limiting, then purged.
  purgeAt: { type: Date, required: true },
}, { timestamps: true });

authTokenSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

const AuthToken = mongoose.models.AuthToken || mongoose.model('AuthToken', authTokenSchema);

export default AuthToken;
