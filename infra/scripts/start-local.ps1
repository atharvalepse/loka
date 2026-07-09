# ──────────────────────────────────────────────────────────────────────────
# LOKA — one-command local startup.
# Brings up the portable Postgres + Redis (under tools/), the FastAPI backend,
# and the Vite frontend. Each server opens in its own window so you see logs.
#
#   Usage:  pwsh infra/scripts/start-local.ps1
#           pwsh infra/scripts/start-local.ps1 -Stop     # stop pg + redis
# ──────────────────────────────────────────────────────────────────────────
param([switch]$Stop)

$ErrorActionPreference = "Stop"
$Root    = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$Tools   = Join-Path $Root "tools"
$PgBin   = Join-Path $Tools "pgsql\bin"
$PgData  = Join-Path $Tools "pgdata"
$PgLog   = Join-Path $Tools "pg.log"
$RedisExe = Join-Path $Tools "redis\redis-server.exe"
$Venv    = Join-Path $Root "backend\.venv\Scripts"
$PgPort  = 5433

function PgExe($n) { Join-Path $PgBin "$n.exe" }

if ($Stop) {
  Write-Host "Stopping Postgres + Redis..." -ForegroundColor Yellow
  if (Test-Path $PgData) { & (PgExe pg_ctl) -D $PgData stop -m fast 2>$null }
  Get-Process redis-server -ErrorAction SilentlyContinue | Stop-Process -Force
  Write-Host "Stopped." -ForegroundColor Green
  return
}

# ── 1. Postgres ────────────────────────────────────────────────────────────
& (PgExe pg_isready) -p $PgPort -q
if ($LASTEXITCODE -ne 0) {
  Write-Host "Starting Postgres on port $PgPort..." -ForegroundColor Cyan
  & (PgExe pg_ctl) -D $PgData -l $PgLog -o "-p $PgPort" -w start
} else {
  Write-Host "Postgres already running." -ForegroundColor DarkGray
}

# ── 2. Redis ───────────────────────────────────────────────────────────────
if (-not (Test-NetConnection -ComputerName localhost -Port 6379 -WarningAction SilentlyContinue).TcpTestSucceeded) {
  Write-Host "Starting Redis on port 6379..." -ForegroundColor Cyan
  Start-Process -FilePath $RedisExe -ArgumentList "--port 6379" -WindowStyle Hidden
} else {
  Write-Host "Redis already running." -ForegroundColor DarkGray
}

# ── 3. Migrations ──────────────────────────────────────────────────────────
Write-Host "Applying database migrations..." -ForegroundColor Cyan
Push-Location (Join-Path $Root "backend")
& (Join-Path $Venv "python.exe") -m alembic upgrade head
Pop-Location

# ── 4. Backend (own window) ────────────────────────────────────────────────
Write-Host "Launching backend on http://localhost:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList @(
  "-NoExit", "-Command",
  "cd '$Root\backend'; & '$Venv\python.exe' -m uvicorn app.main:app --port 8000 --reload"
)

# ── 5. Frontend (own window) ───────────────────────────────────────────────
Write-Host "Launching frontend on http://localhost:5180 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList @(
  "-NoExit", "-Command",
  "cd '$Root\frontend'; npm run dev"
)

Write-Host "`nLOKA is starting up:" -ForegroundColor Green
Write-Host "  Frontend : http://localhost:5180" -ForegroundColor Gray
Write-Host "  Backend  : http://localhost:8000  (API docs at /docs)" -ForegroundColor Gray
Write-Host "  Stop DB  : pwsh infra/scripts/start-local.ps1 -Stop" -ForegroundColor Gray
