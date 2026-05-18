import express from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import authMiddleware from '../middleware/auth.js';
import { requirePermission, PERMISSIONS, ROLES } from '../rbac.js';

const router = express.Router();

// All user-management routes require the user.manage permission.
router.use(authMiddleware, requirePermission(PERMISSIONS.USER_MANAGE));

const sanitize = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  active: u.active !== false,
  createdAt: u.createdAt
});

// Guard: never let the last *active admin* be removed, demoted, or disabled —
// that would lock everyone out of user management permanently.
async function wouldStrandAdmins(targetUser, { newRole, newActive } = {}) {
  const stillAdmin =
    (newRole ?? targetUser.role) === 'admin' &&
    (newActive ?? targetUser.active) !== false;
  if (stillAdmin) return false; // target remains an active admin
  const otherActiveAdmins = await User.countDocuments({
    _id: { $ne: targetUser._id },
    role: 'admin',
    active: { $ne: false }
  });
  return otherActiveAdmins === 0;
}

router.get('/', async (req, res) => {
  const users = await User.find().sort({ createdAt: 1 });
  res.json({ users: users.map(sanitize) });
});

router.post('/', async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email and password are required.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }
  if (role && !ROLES.includes(role)) {
    return res.status(400).json({ message: `Role must be one of: ${ROLES.join(', ')}.` });
  }
  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    return res.status(409).json({ message: 'A user with that email already exists.' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    passwordHash,
    role: ROLES.includes(role) ? role : 'tech'
  });
  res.status(201).json(sanitize(user));
});

// Update name / role / active / password. Self-protection + last-admin guard.
router.put('/:id', async (req, res) => {
  const { name, role, active, password } = req.body;
  const target = await User.findById(req.params.id);
  if (!target) {
    return res.status(404).json({ message: 'User not found.' });
  }
  const isSelf = String(target._id) === String(req.user.id);

  if (role !== undefined && !ROLES.includes(role)) {
    return res.status(400).json({ message: `Role must be one of: ${ROLES.join(', ')}.` });
  }
  if (isSelf && role !== undefined && role !== target.role) {
    return res.status(400).json({ message: 'You cannot change your own role.' });
  }
  if (isSelf && active === false) {
    return res.status(400).json({ message: 'You cannot deactivate your own account.' });
  }

  const changingRoleOrActive =
    (role !== undefined && role !== target.role) ||
    (active !== undefined && active !== target.active);
  if (changingRoleOrActive &&
      (await wouldStrandAdmins(target, { newRole: role, newActive: active }))) {
    return res.status(400).json({ message: 'Cannot remove the last active admin.' });
  }

  if (password !== undefined && String(password).length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }

  if (name !== undefined) target.name = name.trim();
  if (role !== undefined) target.role = role;
  if (active !== undefined) target.active = !!active;
  if (password) target.passwordHash = await bcrypt.hash(password, 10);
  await target.save();
  res.json(sanitize(target));
});

router.delete('/:id', async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) {
    return res.status(404).json({ message: 'User not found.' });
  }
  if (String(target._id) === String(req.user.id)) {
    return res.status(400).json({ message: 'You cannot delete your own account.' });
  }
  if (await wouldStrandAdmins(target, { newActive: false })) {
    return res.status(400).json({ message: 'Cannot delete the last active admin.' });
  }
  await target.deleteOne();
  res.json({ message: 'User deleted successfully.' });
});

export default router;
