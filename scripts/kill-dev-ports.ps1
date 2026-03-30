$ports = @(4000, 8000)

foreach ($port in $ports) {
  $pids = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique

  if (-not $pids) {
    Write-Output "Port $port is free"
    continue
  }

  foreach ($procId in $pids) {
    try {
      Stop-Process -Id $procId -Force -ErrorAction Stop
      Write-Output "Stopped PID $procId on port $port"
    } catch {
      Write-Output "Could not stop PID $procId on port ${port}: $($_.Exception.Message)"
    }
  }
}
