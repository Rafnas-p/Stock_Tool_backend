import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  const token =
    (header && header.startsWith('Bearer ') && header.slice(7)) ||
    req.cookies?.token;

  if (!token) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = payload.sub;
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
}

export async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization;
  const token =
    (header && header.startsWith('Bearer ') && header.slice(7)) ||
    req.cookies?.token;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('_id');
    if (user) req.userId = user._id.toString();
  } catch {
    /* ignore */
  }
  next();
}
