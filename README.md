# Predefine Replies

A full-stack Dockerized application for managing predefined support replies and searching by ticket/error text.

## What is included

- Backend: Node.js + Express + MongoDB
- Frontend: React + Vite
- Docker support for backend, frontend, and MongoDB
- JWT authentication with user roles
- Search endpoint for error text matching
- Jenkins pipeline example for CI/CD

## Quick start

1. Copy the backend example env file:

```bash
cp backend/.env.example backend/.env
```

2. Update `backend/.env` values if needed.

3. Build and run with Docker Compose:

```bash
cd /home/ubuntu/predefine
sudo docker-compose up --build -d
```

4. Seed the default admin user:

```bash
cd backend
npm install
npm run seed
```

5. Open the frontend at `http://localhost:8000` and login with the seeded admin credentials.

## Default ports

- Frontend: `8000`
- Backend: `5000`
- MongoDB: `27017`

## GitHub repository

This repository is configured for `https://github.com/Praveenamin/predefine.git`.

## Jenkins

Use the provided `Jenkinsfile` with a Docker Hub credential stored in Jenkins as `dockerhub-credentials`.

## Notes

- The backend uses `MONGO_URI` and `JWT_SECRET` from `backend/.env`.
- Frontend development server proxies `/api` requests to `http://localhost:5000`.
- For production, replace `JWT_SECRET` and admin credentials with secure values.
