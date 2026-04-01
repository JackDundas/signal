# Signal — Setup Guide

## Prerequisites
- Docker Desktop
- Node.js 20+
- Python 3.12+

---

## Step 1: Configure API Keys

Copy the example env file and fill in your keys:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

| Key | Where to get it | Cost |
|-----|----------------|------|
| `ANTHROPIC_API_KEY` | console.anthropic.com | Pay per use (~$5 for heavy daily use) |
| `POLYGON_API_KEY` | polygon.io | $29/mo Starter |
| `NEWS_API_KEY` | newsapi.org | Free (100 req/day dev tier) |
| `ALPHA_VANTAGE_API_KEY` | alphavantage.co | Free |

**Minimum to get started:** Just `ANTHROPIC_API_KEY`. The app will use yfinance (free) for market data and RSS feeds for news.

---

## Step 2: Start with Docker (recommended)

```bash
docker-compose up -d
```

This starts:
- PostgreSQL on port 5432
- Redis on port 6379
- FastAPI backend on port 8000
- Next.js frontend on port 3000

Open: http://localhost:3000

---

## Step 3: Start without Docker (dev mode)

### Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # then edit .env
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Requires PostgreSQL and Redis running locally. Quickest way: `docker-compose up postgres redis -d`

---

## Step 4: Load your first data

Once running, trigger an initial news fetch:

```bash
curl -X POST http://localhost:8000/api/news/refresh
```

Or click the refresh button in the top bar of the dashboard.

---

## Features by API Key

| Feature | No keys | + Anthropic | + Polygon |
|---------|---------|-------------|-----------|
| Market quotes | yfinance (free) | yfinance | Real-time |
| News feed | RSS only | RSS + summarized | RSS + summarized |
| AI analysis | Placeholder | Full bear/bull/neutral | Full + Greeks context |
| Greeks dashboard | Basic (yfinance OC) | Basic | Full GEX + vol surface |
| Morning digest | Off | Full AI digest | Full AI digest |

---

## Project Structure

```
signal/
├── frontend/           Next.js 14 app
│   └── src/
│       ├── app/        Pages (dashboard, analysis, greeks, etc.)
│       ├── components/ UI components
│       ├── lib/        API client, utils
│       └── types/      TypeScript types
├── backend/            FastAPI app
│   └── app/
│       ├── api/        Route handlers
│       ├── models/     SQLAlchemy models
│       ├── services/   Business logic (news, AI, market data, Greeks)
│       ├── core/       Config, cache
│       └── db/         Database setup
└── docker-compose.yml
```
