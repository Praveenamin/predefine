/**
 * Frontend mirror of backend/src/rbac.js. Used only to show/hide UI — the
 * server is always the source of truth and re-checks every request. Keep
 * this in sync with the backend permission map.
 */
export const PERMISSIONS = {
  REPLY_READ: 'reply.read',
  REPLY_CREATE: 'reply.create',
  REPLY_UPDATE_OWN: 'reply.update.own',
  REPLY_UPDATE_ANY: 'reply.update.any',
  REPLY_DELETE: 'reply.delete',
  USER_MANAGE: 'user.manage'
};

const P = PERMISSIONS;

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

export function can(role, permission) {
  return (ROLE_PERMISSIONS[role] || []).includes(permission);
}
