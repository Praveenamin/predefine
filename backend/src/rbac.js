/**
 * Centralized RBAC.
 *
 * One place defines every permission and which roles hold it. Route handlers
 * never compare role strings directly — they call `requirePermission(...)` or
 * `can(...)`. Adding a role or moving a capability is a single edit here.
 */

// Permission catalog (the verbs the app can authorize).
export const PERMISSIONS = {
  REPLY_READ: 'reply.read',
  REPLY_CREATE: 'reply.create',
  REPLY_UPDATE_OWN: 'reply.update.own', // edit a reply you created
  REPLY_UPDATE_ANY: 'reply.update.any', // edit anyone's reply
  REPLY_DELETE: 'reply.delete',
  USER_MANAGE: 'user.manage'            // list/create/update/delete users
};

const P = PERMISSIONS;

// Role → permissions. `tech` is a normal contributor; `admin` is unrestricted.
const ROLE_PERMISSIONS = {
  tech: [P.REPLY_READ, P.REPLY_CREATE, P.REPLY_UPDATE_OWN],
  admin: [
    P.REPLY_READ,
    P.REPLY_CREATE,
    P.REPLY_UPDATE_OWN,
    P.REPLY_UPDATE_ANY,
    P.REPLY_DELETE,
    P.USER_MANAGE
  ]
};

export const ROLES = Object.keys(ROLE_PERMISSIONS);

export function permissionsForRole(role) {
  return ROLE_PERMISSIONS[role] || [];
}

export function can(role, permission) {
  return permissionsForRole(role).includes(permission);
}

/**
 * Express middleware factory. Assumes an auth middleware already populated
 * `req.user` (with `.role`). Returns 401 if unauthenticated, 403 if the
 * role lacks the permission.
 */
export function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authorization required.' });
    }
    if (!can(req.user.role, permission)) {
      return res.status(403).json({ message: 'Insufficient permissions.' });
    }
    next();
  };
}
