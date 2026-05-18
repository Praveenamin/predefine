import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import authMiddleware from '../middleware/auth.js';
import { requirePermission, PERMISSIONS } from '../rbac.js';
import { JWT_SECRET } from '../config.js';

const router = express.Router();

const createToken = (user) => {
  return jwt.sign({ id: user._id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: '12h' });
};

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }
  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user) {
    return res.status(401).json({ message: 'Invalid credentials.' });
  }
  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    return res.status(401).json({ message: 'Invalid credentials.' });
  }
  if (user.active === false) {
    return res.status(403).json({ message: 'This account has been disabled.' });
  }
  const token = createToken(user);
  res.json({ token, user: { id: user._id, email: user.email, name: user.name, role: user.role } });
});

// Account creation requires the user.manage permission (admins only).
// Kept for backward compatibility; the canonical path is POST /api/users.
router.post('/register', authMiddleware, requirePermission(PERMISSIONS.USER_MANAGE), async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email and password are required.' });
  }
  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    return res.status(409).json({ message: 'User already exists.' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = new User({ name: name.trim(), email: email.toLowerCase().trim(), passwordHash, role: role === 'admin' ? 'admin' : 'tech' });
  await user.save();
  res.status(201).json({ message: 'User created.' });
});

// Self-service password change. Any authenticated user; must prove they
// know the current password before setting a new one.
router.post('/change-password', authMiddleware, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: 'Current and new password are required.' });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ message: 'New password must be at least 6 characters.' });
  }
  const user = await User.findById(req.user.id);
  if (!user) {
    return res.status(404).json({ message: 'User not found.' });
  }
  const match = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!match) {
    return res.status(400).json({ message: 'Current password is incorrect.' });
  }
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ message: 'Password updated successfully.' });
});

router.get('/me', async (req, res) => {
  const authHeader = req.headers.authorization?.split(' ')[1];
  if (!authHeader) return res.status(401).json({ message: 'Unauthorized.' });
  try {
    const payload = jwt.verify(authHeader, JWT_SECRET);
    const user = await User.findById(payload.id).select('-passwordHash');
    res.json(user);
  } catch (error) {
    res.status(401).json({ message: 'Unauthorized.' });
  }
});

export default router;
