#!/bin/bash
# Signal — Stop all services

pkill -f "uvicorn app.main" > /dev/null 2>&1
pkill -f "next dev" > /dev/null 2>&1
echo "✅ Signal stopped"
