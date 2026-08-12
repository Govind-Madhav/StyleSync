# Port Configuration Guide

## Frontend (React + Vite)
- **Primary Port**: 5173
- **Fallback Ports**: 5174, 5175, 5176 (if 5173 is in use)
- **Configuration**: `vite.config.js` with `strictPort: true` (prevents fallback)
- **API Endpoint**: Configured in `.env` (default: `http://localhost:4000`)

## Backend (Node.js API)
- **Primary Port**: 4000
- **Configuration**: `.env` → `PORT=4000`

## Inference Service (Python)
- **Port**: 8000
- **Configuration**: Run with `python -m uvicorn app:app --port 8000`

## Troubleshooting Port Conflicts

### Issue: Frontend opens on 5174 instead of 5173
**Solution 1 - Kill stuck process:**
```powershell
# On Windows (PowerShell)
./.scripts/kill-dev-ports.ps1
```

**Solution 2 - Manual cleanup:**
```powershell
# Find and kill process on port 5173
Get-NetTCPConnection -LocalPort 5173 -State Listen | Select-Object -ExpandProperty OwningProcess | Stop-Process -Force
```

**Solution 3 - Use custom port:**
If port 5173 is consistently busy, you can use any port and configure it:
```bash
npm run dev -- --port 5180
```
Then update `.env`:
```
VITE_API_BASE=http://localhost:4000
```

### Why does this issue happen?
- Vite starts on port 5173 by default
- If 5173 is already in use (stuck process, conflicting service), Vite falls back to 5174, 5175, etc.
- The frontend still works, but CORS configuration must allow all localhost ports
- This is now handled automatically with the improved CORS rules

## CORS Configuration
The backend now automatically allows:
- Any localhost origin in development (ports 5173+)
- Configured origin from `CORS_ORIGIN` environment variable
- Any origin if `CORS_ORIGIN=*` is set

No changes needed — just works! ✅
