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
