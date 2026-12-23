# Task Management System - SheBuilds Milestone Project 3

A full-stack task management application built with Node.js, Express.js, MongoDB/Mongoose and a sky-blue TaskFlow dashboard.

## Features
- Create, read, update and delete tasks (real MongoDB storage)
- Filter by status and priority, search by title, sort by created/due date
- Task statistics: total, pending, in-progress and completed
- Responsive TaskFlow dashboard with loading states, notifications and delete confirmation
- REST API ready for local Node server and Netlify serverless deployment

## Tech stack
Node.js, Express.js, Mongoose, MongoDB Atlas, serverless-http, Netlify Functions, HTML/CSS/JavaScript.

## Local run
```bash
npm install
cp .env.example .env
# set MONGODB_URI in .env
npm start
```
- API status: http://localhost:5000/
- Dashboard: http://localhost:5000/dashboard
- Health: http://localhost:5000/api/health

## Deployment (Render / Node server)
This project is ready to run as a Node/Express service (e.g. Render Web Service).

- **Build command:** `npm install`
- **Start command:** `npm start`
- **Environment variables (Render Dashboard -> Environment):**
  - `MONGODB_URI` = your MongoDB Atlas connection string (recommended)
  - `NODE_ENV` = `production` (optional)
  - `PORT` is provided by Render automatically (the app already uses `process.env.PORT`)
  - `CORS_ORIGIN` = optional comma-separated frontend origins (for example, `https://your-frontend.example.com`)

The server requires `MONGODB_URI`. Do not configure `MONGO_URI`, `MONGODB_URL`, or `DATABASE_URL` as substitutes.

### Render + MongoDB Atlas checklist (fixes "Could not connect to any servers...")
1. In Atlas, create a DB user and copy the correct password.
2. In Atlas **Network Access**, allow Render to connect:
   - Quick test: add `0.0.0.0/0` (allow from anywhere)
   - Better: use Render static outbound IPs / private networking rules for your setup
3. In Render **Environment**, set `MONGODB_URI` to a valid Atlas URI including the DB name, e.g.
   `mongodb+srv://<user>:<url-encoded-password>@<cluster>.mongodb.net/task_management_db?retryWrites=true&w=majority&appName=Cluster0`
4. If the password contains special characters (`@`, `:`, `/`, `#`, etc.), URL-encode it.
5. Redeploy after changing env vars.

## Netlify deployment (serverless option already included)
`netlify.toml` sets:
- publish: `public`
- functions: `netlify/functions`
- `/api/*` -> `/.netlify/functions/api`

Set `MONGODB_URI` in **Netlify Site settings -> Environment variables** (do not commit `.env`).
Netlify homepage serves the existing dashboard (`public/index.html`). API endpoints are served by the Express app wrapped with `serverless-http`; MongoDB connection is reused across invocations via a cached global promise.

## API endpoints
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Health + DB state |
| POST | `/api/tasks` | Create task |
| GET | `/api/tasks` | List tasks; supports `status`, `priority`, `search`, `sort` |
| GET | `/api/tasks/stats` | Task counts summary |
| GET | `/api/tasks/:id` | Get task |
| PATCH | `/api/tasks/:id` | Update task |
| DELETE | `/api/tasks/:id` | Delete task |

## MongoDB Atlas
Your Atlas connection string must include URL-encoded password and a database name, e.g.
`mongodb+srv://USER:URL_ENCODED_PASSWORD@CLUSTER.mongodb.net/task_management_db?retryWrites=true&w=majority`.
Allow your current IP in Atlas Network Access and use the correct DB user password.

## AI assistance disclosure
AI was used to implement/debug this project and prepare deployment configuration.

## Viva notes
- `server.js` starts the local Express server; `app.js` builds the reusable Express app.
- `netlify/functions/api.js` wraps the same app with `serverless-http`.
- `config/db.js` caches MongoDB connections for serverless efficiency.
- Controllers handle validation; `middleware/errorMiddleware.js` centralizes errors.
