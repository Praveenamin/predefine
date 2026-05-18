# Predefine Replies — Architecture

Internal knowledge base for support staff: store predefined responses for
recurring cPanel/hosting errors and full-text search them by pasting a
ticket/error message.

## Topology

Four Docker containers on host `App-praveen` (public `23.82.14.228`,
internal `10.1.1.126`), orchestrated by [docker-compose.yml](docker-compose.yml):

| Service  | Image / build        | Container port | Host binding            |
|----------|----------------------|----------------|-------------------------|
| nginx    | `Dockerfile.nginx`   | 8080           | `0.0.0.0:8000`          |
| frontend | `frontend/Dockerfile`| 3000           | `0.0.0.0:3000`          |
| backend  | `backend/Dockerfile` | 5000           | `0.0.0.0:5000`          |
| mongo    | `mongo:7.0`          | 27017          | `127.0.0.1:27017` only  |

Containers reach each other by service name on the default compose network
(`mongo`, `backend`, `frontend`).

## Request flow

- Browser loads the SPA from `http://<host>:8000` (nginx → frontend:3000).
- The SPA calls the API **directly** at `http://<host>:5000/api/*`
  (see [frontend/src/api.js](frontend/src/api.js)) — it does *not* currently
  route `/api` through nginx, so the nginx `/api/` block in
  [nginx.conf](nginx.conf) is presently unused.
- Backend talks to MongoDB at `mongodb://mongo:27017/predefined-replies`.

## Backend (Node + Express, ESM)

Entry [backend/src/index.js](backend/src/index.js): helmet, CORS allowlist,
JSON body limit 10kb, morgan logging, then routers + error handler.

- **Config** [backend/src/config.js](backend/src/config.js): reads env vars
  (with `.env` fallback). Secrets/config come from the gitignored
  `backend/.env`, injected at runtime via compose `env_file`.
- **Auth** [backend/src/routes/auth.js](backend/src/routes/auth.js):
  - `POST /api/auth/login` → JWT (12h, HS256, `JWT_SECRET`).
  - `POST /api/auth/register` → **admin-only** (creates `tech` or `admin`).
  - `GET  /api/auth/me`.
- **Replies** [backend/src/routes/replies.js](backend/src/routes/replies.js)
  (all require `Authorization: Bearer <token>`):
  - `GET /` list (filter `q`/`category`/`tag`, paginated).
  - `POST /search` full-text search (Mongo `$text`, top 10 by score).
  - `POST /` create.
  - `GET /:id` fetch one.
  - `PUT /:id` update — **creator or admin only**.
  - `DELETE /:id` delete — **admin only**.
- **Models**: `User` (name, email, passwordHash, role `admin|tech`),
  `Reply` (title, errorPattern, response, category, tags, createdBy) with a
  compound **text index** powering search.
- **Auth middleware** [backend/src/middleware/auth.js](backend/src/middleware/auth.js):
  verifies the bearer JWT, sets `req.user = { id, role, email }`.

## Frontend (React 18 + Vite 5)

Single component [frontend/src/App.jsx](frontend/src/App.jsx): login →
search box + create/edit form + result and recent lists. Token and user are
persisted in `localStorage`; the axios interceptor in
[frontend/src/api.js](frontend/src/api.js) attaches the bearer token.
Replies can be edited (loads into the form) and deleted (admin only) from
the list views.

## Auth model

JWT bearer tokens (no cookies). Roles: `admin` (full control incl. user
creation and reply deletion) and `tech` (create replies, edit own).
The initial admin is created by
[backend/src/seedAdmin.js](backend/src/seedAdmin.js) (`npm run seed`),
using `ADMIN_EMAIL` / `ADMIN_PASSWORD`; it is a no-op if the user exists
(so changing `ADMIN_PASSWORD` later does not rotate an existing admin).

## Build / deploy

```bash
cd /home/ubuntu/predefine
sudo docker-compose up --build -d        # build + run all services
cd backend && npm install && npm run seed # one-time: create admin
```

Default login after seeding: `admin@example.com` / `ChangeMe123!`
(**should be rotated** — see Security notes).

CI: [Jenkinsfile](Jenkinsfile) installs deps, builds the frontend, builds
and pushes `praveenamin/predefine-backend|frontend` images to Docker Hub.

## Security posture & remaining recommendations

Hardened in this change set:

- `POST /api/auth/register` is admin-only (was open + allowed self-promotion
  to `admin`).
- `PUT`/`DELETE /api/replies/:id` enforce creator/admin and admin-only.
- MongoDB no longer published to the public internet (loopback only).
- `JWT_SECRET` rotated to a 48-byte random value; all secrets moved out of
  `docker-compose.yml` into the gitignored `backend/.env`.
- CORS restricted to an explicit `CORS_ORIGINS` allowlist (was allow-all).

Still recommended (not done here):

- **Rotate the admin password** (`ChangeMe123!`) — requires updating the
  existing DB user, not just the env var.
- **Terminate TLS / serve over HTTPS.** All traffic (including the bearer
  token) is currently plaintext HTTP. Needs a domain + certificate.
- **Route the SPA's API calls through nginx** (`/api`) instead of hitting
  port 5000 directly, then stop publishing backend port 5000 publicly.
- Add rate limiting on `/api/auth/login`.
