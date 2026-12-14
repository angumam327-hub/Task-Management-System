# Task Management System — SheBuilds Milestone Project 3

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

## Netlify deployment
`netlify.toml` sets:
- publish: `public`
- functions: `netlify/functions`
- `/api/*` → `/.netlify/functions/api`

Set `MONGODB_URI` in **Netlify Site settings → Environment variables** (do not commit `.env`).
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
