# Signal — Investment Intelligence Platform

Full-stack investment intelligence web app for Canadian investors.

## Stack
- **Frontend**: Next.js 14 (App Router), TypeScript, Tailwind CSS — port **3000**
- **Backend**: Python FastAPI, SQLAlchemy async, PostgreSQL, Redis — port **8000**
- **AI**: Groq (`llama-3.3-70b-versatile`) — free tier, ~14,400 req/day
- **Market data**: yfinance 1.2.0 (uses curl_cffi to bypass Yahoo rate-limiting)

## Starting the app

```bash
# Backend
cd backend
source .venv/bin/activate
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Frontend (separate terminal)
cd frontend
npm run dev
```

Or use the helper scripts:
```bash
./start.sh   # starts both
./stop.sh    # stops both
```

## Key files

| File | Purpose |
|------|---------|
| `backend/.env` | API keys (Groq, DB, Redis) |
| `backend/app/core/config.py` | Settings — `env_ignore_empty=True` is critical |
| `backend/app/services/ai_analysis.py` | Groq prompts — neutral tone |
| `backend/app/services/news_aggregator.py` | RSS feeds (12 sources, no API key needed) |
| `backend/app/api/news.py` | News feed — `sort_by=impact` default |
| `frontend/src/app/(dashboard)/` | All pages |
| `frontend/src/lib/utils.ts` | Shared helpers — uses `-600` colour variants for light theme |
| `frontend/src/types/index.ts` | TypeScript interfaces |

## Pages

| Route | Description |
|-------|-------------|
| `/` | Dashboard — market indices + morning digest |
| `/analysis` | Ticker search landing page |
| `/analysis/[symbol]` | AI bull/bear/neutral analysis |
| `/news` | News feed — sorted by market impact (Groq-scored) |
| `/greeks` | Oil & FX dashboard (OVX, WTI, Brent, CAD/USD, EUR/USD, DXY, GBP/USD, USD/JPY) |
| `/watchlist` | Saved tickers |
| `/settings` | API key management |

## Backend API (prefix: `/api`)

```
GET  /health
GET  /api/analysis/ticker/{symbol}?force_refresh=true
GET  /api/news/feed?sort_by=impact|recent&sentiment=bear|bull|neutral&limit=24
POST /api/news/refresh
GET  /api/news/digest
GET  /api/market/quote/{symbol}
GET  /api/market/indices
GET  /api/watchlist
```

## Environment (backend/.env)

```
DATABASE_URL=postgresql+asyncpg://signal:signal@localhost:5432/signal
REDIS_URL=redis://localhost:6379
AI_PROVIDER=groq
GROQ_API_KEY=gsk_...
GROQ_MODEL=llama-3.3-70b-versatile
```

## Known gotchas

- **`env_ignore_empty=True`** in `config.py` — Claude Code sets empty env vars (e.g. `ANTHROPIC_API_KEY=`) which override the `.env` file without this flag
- **Datetime**: DB uses `TIMESTAMP WITHOUT TIME ZONE` — always use `datetime.utcnow()` not `datetime.now(timezone.utc)` in queries
- **yfinance symbols**: OVX = `^OVX`, WTI = `CL=F`, Brent = `BZ=F`, DXY = `DX-Y.NYB`, CAD/USD = `CADUSD=X`
- **Redis cache**: `redis-cli FLUSHDB` to clear stale analysis if prompts change

## Design system

- **Theme**: Light grey (`#F2F4F8` background, white cards, navy text)
- **Primary**: `--primary: 221 75% 40%` (deep blue)
- **Sentiment colours**: `-600` variants (`text-red-600`, `text-green-600`, `text-amber-600`) — NOT `-400`, those are too light on white
- **Cards**: `bg-white border border-border rounded-xl card-shadow`
- **Neutral AI tone**: Never bear-first. Equal weight to risks and opportunities.

## Features built

- [x] Groq AI analysis (bull/bear/neutral) with neutral prompts
- [x] News feed ranked by market impact (AI-scored `relevance_score`)
- [x] Top Stories hero section (3 highest-impact articles featured)
- [x] Sort toggle: Top Stories / Latest
- [x] Oil & FX dashboard (OVX, WTI, Brent, 5 FX pairs)
- [x] Analysis landing page with ticker search + popular tickers
- [x] Back navigation on analysis detail pages
- [x] Morning digest (AI-generated from top articles)
- [x] Watchlist with price tracking
- [x] Light theme throughout

## Deployment (fully free)

### Services
| Service | What | URL |
|---------|------|-----|
| **Vercel** | Next.js frontend | vercel.com |
| **Render** | FastAPI backend | render.com |
| **Neon** | PostgreSQL | neon.tech |
| **Upstash** | Redis | upstash.com |

### Step-by-step

**1. Push to GitHub**
```bash
cd "/Users/jackdundas/Son of Anton"
git init && git add . && git commit -m "Initial commit"
# Create repo on github.com, then:
git remote add origin https://github.com/YOUR_USERNAME/signal.git
git push -u origin main
```

**2. Neon (PostgreSQL)**
- neon.tech → New project → copy the connection string
- Format: `postgresql://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require`
- The app auto-converts this to `postgresql+asyncpg://` internally

**3. Upstash (Redis)**
- upstash.com → New database → copy the `rediss://` URL
- Set as `REDIS_URL` in Render

**4. Render (FastAPI backend)**
- render.com → New Web Service → connect GitHub repo
- Root directory: `backend`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Set env vars in Render dashboard:
  - `DATABASE_URL` — Neon connection string
  - `REDIS_URL` — Upstash `rediss://` URL
  - `AI_PROVIDER` = `groq`
  - `GROQ_API_KEY` — from console.groq.com
  - `ALLOWED_ORIGINS` — set AFTER Vercel deploy (your `*.vercel.app` URL)

**5. Vercel (Next.js frontend)**
- vercel.com → New Project → import GitHub repo
- Root directory: `frontend`
- Add env var: `NEXT_PUBLIC_API_URL` = your Render URL (e.g. `https://signal-api.onrender.com`)
- Deploy

**6. Final CORS fix**
- Copy your Vercel URL (e.g. `https://signal-xyz.vercel.app`)
- Go to Render → signal-api → Environment → update `ALLOWED_ORIGINS`

### Key deployment notes
- Render free tier sleeps after 15 min inactivity — first request after idle takes ~30s
- `DATABASE_URL` from Neon is auto-converted by `config.py` (no manual editing needed)
- `ALLOWED_ORIGINS` accepts comma-separated values: `https://app.vercel.app,http://localhost:3000`
- Free tiers: Neon 0.5GB, Upstash 10k req/day, Render 750 hrs/month, Vercel unlimited

## Next ideas

- [ ] Price charts (TradingView lightweight-charts)
- [ ] ⌘K command palette for global ticker search
- [ ] Price alerts (schema exists, needs polling job)
- [ ] Earnings calendar (yfinance has data)
- [ ] Yield curve dashboard (2Y/10Y/30Y via `^TNX`, `^FVX`, `^IRX`)
- [ ] "Ask Signal" chat window per ticker
- [ ] Dark mode toggle
- [ ] Historical analysis archive
