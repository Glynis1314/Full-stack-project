# Codebase Onboarding Agent

A MongoDB-backed full-stack MVP that accepts a public GitHub repository URL, queues a worker job, clones the repo, analyzes structure and git history, then renders a polished onboarding report for a new engineer.

## Stack

- React + Vite + Tailwind UI
- React Flow dependency graph visualization
- Node.js + Express API
- MongoDB + Mongoose for users, analyses, results, and logs
- BullMQ + Redis job queue
- Worker process using `git` and `ts-morph`

## What It Does

- Queues repository analyses from the UI or API
- Shallow-clones repositories with `git clone --depth=200`
- Builds a file tree and detects the project stack
- Builds JS/TS import graphs with `ts-morph`
- Computes entry points and hub files from graph centrality
- Computes fragile files from `git log --numstat` and bugfix-like commit messages
- Saves a markdown onboarding guide in MongoDB
- Shows live progress logs, analysis history, metrics, graph, and downloadable report

## Setup

Install dependencies:

```bash
npm install
```

Copy the example environment file:

```bash
cp .env.example .env
```

Start MongoDB and Redis locally with Docker:

```bash
docker run --name onboarding-mongo -p 27017:27017 -d mongo:7
docker run --name onboarding-redis -p 6379:6379 -d redis:7
```

If those containers already exist:

```bash
docker start onboarding-mongo onboarding-redis
```

Run everything in development:

```bash
npm run dev:all
```

Or run each process separately:

```bash
npm run dev
npm run worker
npm run client
```

Open the UI:

```text
http://localhost:5173
```

## Production Build

Build the frontend:

```bash
npm run build
```

Start the API:

```bash
npm start
```

When `dist/` exists, Express serves the React app from the same server.

## API Examples

Health check:

```bash
curl http://localhost:3001/health
```

Create a demo user:

```bash
curl -X POST http://localhost:3001/users/demo
```

Create an analysis:

```bash
curl -X POST http://localhost:3001/analyze \
  -H "Content-Type: application/json" \
  -d "{\"repoUrl\":\"https://github.com/expressjs/express\",\"userId\":\"<mongo-user-id>\"}"
```

Poll status, logs, and result:

```bash
curl http://localhost:3001/analyze/<analysisId>
curl http://localhost:3001/analyze/<analysisId>/logs
curl http://localhost:3001/analyze/<analysisId>/result
```

## Notes

The app uses MongoDB instead of Postgres from the original architecture. LLM reasoning is intentionally represented by a deterministic report generator for now, so the project runs locally without API keys. A future step can replace or augment `src/worker/analysis/reportGenerator.js` with a structured LLM call and verification loop.
