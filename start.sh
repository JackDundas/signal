#!/bin/bash
# Signal — Start all services

echo "🚀 Starting Signal..."

# Ensure PostgreSQL and Redis are running
brew services start postgresql@16 > /dev/null 2>&1
brew services start redis > /dev/null 2>&1
echo "✅ PostgreSQL & Redis running"

# Kill any existing processes
pkill -f "uvicorn app.main" > /dev/null 2>&1
pkill -f "next dev" > /dev/null 2>&1
sleep 1

BASEDIR="$(cd "$(dirname "$0")" && pwd)"

# Start backend
cd "$BASEDIR/backend"
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload > /tmp/signal-backend.log 2>&1 &
echo "✅ Backend started (http://localhost:8000)"

# Start frontend
cd "$BASEDIR/frontend"
npm run dev > /tmp/signal-frontend.log 2>&1 &
echo "✅ Frontend started (http://localhost:3000)"

echo ""
echo "📊 Signal is ready → http://localhost:3000"
echo ""
echo "Logs:"
echo "  Backend:  tail -f /tmp/signal-backend.log"
echo "  Frontend: tail -f /tmp/signal-frontend.log"
