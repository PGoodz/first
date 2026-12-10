# Straight Goodz checkout: one-time setup on Windows. Run this from the worker folder:
#   powershell -ExecutionPolicy Bypass -File setup.ps1
# It logs you in to Cloudflare, deploys the worker, saves the Square and Printful keys as secrets
# (they never touch this file), and registers the Square webhook. Re-run it any time; it only changes
# what you enter.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$SquareVersion = '2025-04-16'

function Put-Secret($name, $value) {
  if ([string]::IsNullOrWhiteSpace($value)) { Write-Host "  (skipped $name)"; return }
  $value | npx --yes wrangler secret put $name | Out-Null
  Write-Host "  saved $name"
}

Write-Host ""
Write-Host "== 1/5  Cloudflare login (a browser tab opens: sign in or create a free account, then click Allow)" -ForegroundColor Cyan
npx --yes wrangler whoami 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { npx --yes wrangler login }

Write-Host ""
Write-Host "== 2/5  Deploying the worker" -ForegroundColor Cyan
$deployOut = npx --yes wrangler deploy 2>&1 | Tee-Object -Variable deployLines
$workerUrl = ($deployLines | Out-String | Select-String -Pattern 'https://[a-z0-9.-]+\.workers\.dev' -AllMatches).Matches | Select-Object -First 1 -ExpandProperty Value
if (-not $workerUrl) { $workerUrl = Read-Host "Paste the worker URL printed above (https://....workers.dev)" }
$workerUrl = $workerUrl.TrimEnd('/')
Write-Host "  worker is live at $workerUrl"

Write-Host ""
Write-Host "== 3/5  Square" -ForegroundColor Cyan
Write-Host "  In the Square Developer dashboard (https://developer.squareup.com/apps) open your app,"
Write-Host "  go to Credentials, switch to Production, and copy the Production Access Token."
$squareToken = Read-Host "  Paste the Square production access token"
if ($squareToken) {
  $h = @{ Authorization = "Bearer $squareToken"; 'Square-Version' = $SquareVersion; 'Content-Type' = 'application/json' }
  $locs = (Invoke-RestMethod -Uri 'https://connect.squareup.com/v2/locations' -Headers $h).locations | Where-Object { $_.status -eq 'ACTIVE' }
  $loc = $locs | Select-Object -First 1
  if ($locs.Count -gt 1) { Write-Host "  locations: " ($locs | ForEach-Object { "$($_.id) ($($_.name))" }) -join ', ' ; $pick = Read-Host "  Location id to use [default $($loc.id)]"; if ($pick) { $loc = $locs | Where-Object { $_.id -eq $pick } } }
  Write-Host "  using location $($loc.name) ($($loc.id)), currency $($loc.currency)"
  Put-Secret 'SQUARE_ACCESS_TOKEN' $squareToken
  Put-Secret 'SQUARE_LOCATION_ID' $loc.id

  # webhook: payment events -> the worker -> Printful order
  $notify = "$workerUrl/webhooks/square"
  $existing = (Invoke-RestMethod -Uri 'https://connect.squareup.com/v2/webhooks/subscriptions?include_disabled=true' -Headers $h).subscriptions | Where-Object { $_.notification_url -eq $notify } | Select-Object -First 1
  if ($existing) {
    Write-Host "  webhook already registered ($($existing.id))"
    $sub = (Invoke-RestMethod -Uri "https://connect.squareup.com/v2/webhooks/subscriptions/$($existing.id)" -Headers $h).subscription
  } else {
    $body = @{ idempotency_key = [guid]::NewGuid().ToString(); subscription = @{ name = 'Straight Goodz checkout'; enabled = $true; event_types = @('payment.updated', 'payment.created'); notification_url = $notify; api_version = $SquareVersion } } | ConvertTo-Json -Depth 5
    $sub = (Invoke-RestMethod -Method Post -Uri 'https://connect.squareup.com/v2/webhooks/subscriptions' -Headers $h -Body $body).subscription
    Write-Host "  webhook registered ($($sub.id))"
  }
  if ($sub.signature_key) { Put-Secret 'SQUARE_WEBHOOK_SIGNATURE_KEY' $sub.signature_key }
  else { $k = Read-Host "  Square did not return the signature key. Open Developer dashboard > Webhooks > Subscriptions > 'Straight Goodz checkout' and paste the Signature key"; Put-Secret 'SQUARE_WEBHOOK_SIGNATURE_KEY' $k }
}

Write-Host ""
Write-Host "== 4/5  Printful" -ForegroundColor Cyan
Write-Host "  Printful dashboard > Settings > Stores: the 'Manual order / API' store. Its id is the number in the URL."
Write-Host "  Printful dashboard > Settings > Developers > Tokens: a token with orders and products scopes for that store."
$pfToken = Read-Host "  Paste the Printful token (or Enter to keep the current one)"
Put-Secret 'PRINTFUL_TOKEN' $pfToken
$pfStore = Read-Host "  Printful store id (or Enter to keep)"
Put-Secret 'PRINTFUL_STORE_ID' $pfStore
$support = Read-Host "  Support email shown on the Square checkout page (optional)"
Put-Secret 'SUPPORT_EMAIL' $support

Write-Host ""
Write-Host "== 5/5  Done" -ForegroundColor Green
Write-Host "  Paste this into the admin page, Site & checkout tab, 'Checkout worker URL':"
Write-Host "    $workerUrl" -ForegroundColor Yellow
Write-Host "  Orders arrive in Printful as drafts for you to approve. To send them straight to production,"
Write-Host "  set PRINTFUL_AUTO_CONFIRM = ""1"" in wrangler.toml and run: npx wrangler deploy"
try { $health = Invoke-RestMethod -Uri "$workerUrl/health"; Write-Host "  health check: ok ($($health.square))" } catch { Write-Host "  health check failed: $_" -ForegroundColor Red }
