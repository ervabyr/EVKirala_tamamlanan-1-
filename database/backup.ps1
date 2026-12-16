# EVKirala PostgreSQL yedekleme (Windows PowerShell)
# Görev Zamanlayıcı ile günde 1 kez çalıştırın. Son 7 yedek korunur.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $projectRoot 'server\.env'
if (-not (Test-Path $envFile)) { throw "server\.env bulunamadı: $envFile" }

$line = Get-Content $envFile | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
if (-not $line) { throw 'DATABASE_URL ayarı bulunamadı.' }
$dbUrl = $line.Substring('DATABASE_URL='.Length).Trim()
$uri = [System.Uri]$dbUrl
$dbName = $uri.AbsolutePath.TrimStart('/')
$credential = $uri.UserInfo.Split(':', 2)
$dbUser = [System.Uri]::UnescapeDataString($credential[0])
$dbPassword = if ($credential.Length -gt 1) { [System.Uri]::UnescapeDataString($credential[1]) } else { '' }
$dbHost = $uri.Host
$dbPort = if ($uri.Port -gt 0) { $uri.Port } else { 5432 }

$backupDir = Join-Path $PSScriptRoot 'backups'
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$fileName = 'evkirala_{0}.dump' -f (Get-Date -Format 'yyyyMMdd_HHmmss')
$backupPath = Join-Path $backupDir $fileName
$env:PGPASSWORD = $dbPassword
try {
    & pg_dump -h $dbHost -p $dbPort -U $dbUser -d $dbName -F c -f $backupPath
    if ($LASTEXITCODE -ne 0) { throw 'pg_dump yedekleme işlemi başarısız oldu.' }
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
Get-ChildItem $backupDir -Filter 'evkirala_*.dump' -File |
    Sort-Object LastWriteTime -Descending |
    Select-Object -Skip 7 |
    Remove-Item -Force
Write-Host "Yedek oluşturuldu: $backupPath"
