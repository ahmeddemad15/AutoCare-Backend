# AutoCare-Backend
# AutoCare Backend

## Local setup

```bash
npm install
cp .env.example .env
npm run dev
```

Set `DB` in `.env` to a local MongoDB or MongoDB Atlas connection string.

## Center API

Base path: `/api/centers`

| Method | Path | Purpose |
|---|---|---|
| POST | `/register` | Register a service center |
| GET | `/:centerId/dashboard` | Load center dashboard data |
| GET | `/:centerId/profile` | Load center profile |
| PUT/PATCH | `/:centerId/profile` | Update center profile |
| PUT/PATCH | `/:centerId/settings` | Update center settings |
| POST | `/:centerId/branches` | Create a branch |
| GET | `/:centerId/branches` | List center branches |
| GET | `/:centerId/branches/:branchId` | Load one branch |
| PUT/PATCH | `/:centerId/branches/:branchId` | Update a branch |
| PATCH | `/:centerId/branches/:branchId/status` | Enable or disable a branch |
| DELETE | `/:centerId/branches/:branchId` | Delete a branch |

Health check: `GET /health`

Run the API integration test against a disposable local MongoDB instance:

```bash
npm test
```

## Team integration

Authentication and authorization middleware must set `req.user`. The center
middleware integration should set `req.user.centerId` for center accounts.

## Temporary Vercel/Render testing

For temporary center login only, deploy this service as a Render Web Service
with build command `npm ci` and start command `npm start`. Set `DB` to a
reachable MongoDB Atlas URI, `NODE_ENV=production`,
`TEMP_AUTH_ENABLED=true`, and `FRONTEND_ORIGINS` to include
`https://autocare-sandy-seven.vercel.app`. Configure the `TEMP_AUTH_*` and
`TEMP_CENTER_*` values from `.env.example` as Render environment variables;
never commit their values.

Run `npm run seed:temp-auth` once against the same database to create the
temporary test account and center. In Vercel, set `VITE_API_URL` to
`https://<your-render-service>.onrender.com/api` and redeploy. Disable
`TEMP_AUTH_ENABLED` and remove these temporary variables after Ahmed's real
authentication is integrated.
