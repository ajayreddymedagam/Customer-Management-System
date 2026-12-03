# Customer Management System

Node.js + Express + MongoDB, JWT authentication.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill in `MONGO_URI` and `JWT_SECRET`
3. `npm run dev` (or `npm start`)

## Endpoints
| Method | Route | Access |
|---|---|---|
| POST | /api/register | Public |
| POST | /api/login | Public |
| GET | /api/profile | Logged in |
| POST | /api/customers | Logged in |
| GET | /api/customers?search=&status=&page=&limit= | Logged in |
| GET | /api/customers/:id | Logged in |
| PUT | /api/customers/:id | Logged in |
| DELETE | /api/customers/:id | Admin only |
| POST | /api/customers/:customerId/interactions | Logged in |
| GET | /api/customers/:customerId/interactions | Logged in |
| GET | /api/dashboard/stats | Logged in |

Send the token as `Authorization: Bearer <token>`.
To make an admin, change a user's `role` to `admin` in MongoDB Atlas.

## Deployed URL
(add Render URL here)

## Team
(add member names and tasks here)
