# Switch the checkout to live Square payments, with Apple Pay and Google Pay.
# Reads C:\Users\PGood\StraightGoodz\SECRETS.txt (SQUARE_ACCESS_TOKEN=..., optional PRINTFUL_TOKEN=..., optional SUPPORT_EMAIL=...),
# never prints a secret, and deletes that file at the end. Progress goes to finish-square.log.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$log = Join-Path $PSScriptRoot 'finish-square.log'
function Say($m) { Write-Host $m; Add-Content -Path $log -Value $m }
Set-Content -Path $log -Value "finish-square $(Get-Date -Format s)"
$secretsFile = 'C:\Users\PGood\StraightGoodz\SECRETS.txt'
$vals = @{}
if (Test-Path $secretsFile) { Get-Content $secretsFile | ForEach-Object { if ($_ -match '^\s*([A-Z_]+)\s*=\s*(\S+)\s*$') { $vals[$matches[1]] = $matches[2] } } }
$tok = $vals['SQUARE_ACCESS_TOKEN']
if (-not $tok -or $tok -like 'paste*') { Say '! SQUARE_ACCESS_TOKEN is not filled in SECRETS.txt yet'; exit 1 }
$base = 'https://connect.squareup.com'; $ver = '2025-04-16'
$h = @{ Authorization = "Bearer $tok"; 'Square-Version' = $ver; 'Content-Type' = 'application/json' }

# 1. the live account and its location
try { $locs = (Invoke-RestMethod "$base/v2/locations" -Headers $h).locations | Where-Object { $_.status -eq 'ACTIVE' } }
catch { Say "! Square refused the token ($($_.Exception.Message)). It must be the PRODUCTION access token."; exit 1 }
$loc = $locs | Where-Object { $_.currency -eq 'CAD' } | Select-Object -First 1
if (-not $loc) { $loc = $locs | Select-Object -First 1 }
Say "location: $($loc.name) ($($loc.id)), currency $($loc.currency), country $($loc.country)"
$toml = Get-Content wrangler.toml -Raw
$toml = [regex]::Replace($toml, '(?m)^SQUARE_LOCATION_ID\s*=\s*"[^"]*"', "SQUARE_LOCATION_ID = ""$($loc.id)""")
$toml = [regex]::Replace($toml, '(?m)^SQUARE_ENV\s*=\s*"[^"]*"', 'SQUARE_ENV = "production"')
if ($vals['SUPPORT_EMAIL']) { $toml = [regex]::Replace($toml, '(?m)^SUPPORT_EMAIL\s*=\s*"[^"]*"', "SUPPORT_EMAIL = ""$($vals['SUPPORT_EMAIL'])""") }
Set-Content wrangler.toml -Value $toml -NoNewline
Say 'wrangler.toml: production, live location'

# 2. Apple Pay and Google Pay on payment links (account setting)
try {
  $ms = (Invoke-RestMethod "$base/v2/online-checkout/merchant-settings" -Headers $h).merchant_settings
  Say "wallets before: apple_pay=$($ms.payment_methods.apple_pay.enabled) google_pay=$($ms.payment_methods.google_pay.enabled)"
  $body = @{ merchant_settings = @{ payment_methods = @{ apple_pay = @{ enabled = $true }; google_pay = @{ enabled = $true } } } } | ConvertTo-Json -Depth 6
  $ms2 = (Invoke-RestMethod -Method Put "$base/v2/online-checkout/merchant-settings" -Headers $h -Body $body).merchant_settings
  Say "wallets now: apple_pay=$($ms2.payment_methods.apple_pay.enabled) google_pay=$($ms2.payment_methods.google_pay.enabled)"
} catch { Say "! wallet settings not changed ($($_.Exception.Message)); turn them on in Square Dashboard > Payment Links > Settings" }

# 3. the webhook on the live account (paid orders -> Printful)
$worker = 'https://straightgoodz-checkout.pgoodman.workers.dev'; $notify = "$worker/webhooks/square"
$subs = (Invoke-RestMethod "$base/v2/webhooks/subscriptions?include_disabled=true" -Headers $h).subscriptions
$ex = $subs | Where-Object { $_.notification_url -eq $notify } | Select-Object -First 1
if ($ex) {
  $sub = (Invoke-RestMethod "$base/v2/webhooks/subscriptions/$($ex.id)" -Headers $h).subscription
  Say "webhook already registered ($($sub.id)), enabled=$($sub.enabled)"
} else {
  $b = @{ idempotency_key = [guid]::NewGuid().ToString(); subscription = @{ name = 'Straight Goodz checkout'; enabled = $true; event_types = @('payment.updated', 'payment.created'); notification_url = $notify; api_version = $ver } } | ConvertTo-Json -Depth 5
  $sub = (Invoke-RestMethod -Method Post "$base/v2/webhooks/subscriptions" -Headers $h -Body $b).subscription
  Say "webhook registered ($($sub.id))"
}
$sig = $sub.signature_key
if (-not $sig) {
  $b = @{ idempotency_key = [guid]::NewGuid().ToString() } | ConvertTo-Json
  $sig = (Invoke-RestMethod -Method Post "$base/v2/webhooks/subscriptions/$($sub.id)/signature-key" -Headers $h -Body $b).signature_key
  Say 'webhook signature key rotated to read it'
}

# 4. secrets into Cloudflare (stdin, never echoed back)
function Put-Secret($name, $value) {
  if ([string]::IsNullOrWhiteSpace($value)) { Say "  (skipped ${name}: not provided)"; return }
  $out = cmd /c "echo $value| npx --yes wrangler secret put $name 2>&1"
  if ($LASTEXITCODE -eq 0) { Say "  saved $name" } else { Say "  ! $name failed: $(($out | Select-Object -Last 2) -join ' ')" }
}
Say 'secrets:'
Put-Secret 'SQUARE_ACCESS_TOKEN' $tok
Put-Secret 'SQUARE_WEBHOOK_SIGNATURE_KEY' $sig
Put-Secret 'PRINTFUL_TOKEN' $vals['PRINTFUL_TOKEN']

# 5. deploy
$ErrorActionPreference = 'Continue'
$dep = cmd /c "npx --yes wrangler deploy 2>&1"
if ($LASTEXITCODE -eq 0) { Say 'deploy: ok' } else { Say "! deploy failed: $(($dep | Select-Object -Last 6) -join ' | ')"; Remove-Item $secretsFile -Force -ErrorAction SilentlyContinue; exit 1 }
Start-Sleep -Seconds 5
try { $hl = Invoke-RestMethod "$worker/health"; Say "health: square=$($hl.square) printful=$($hl.printful) apple_pay=$($hl.wallets.apple_pay) google_pay=$($hl.wallets.google_pay)" } catch { Say "! health check failed: $($_.Exception.Message)" }

# 6. a test checkout link (nothing is charged), then delete it
try {
  $cb = @{ items = @(@{ id = 'sticker-pack'; colour = 'white'; qty = 1 }) } | ConvertTo-Json -Depth 4
  $co = Invoke-RestMethod -Method Post "$worker/checkout" -Headers @{ Origin = 'https://pgoodz.github.io'; 'Content-Type' = 'application/json' } -Body $cb
  Say "test checkout: link created on $(([uri]$co.url).Host), subtotal $($co.subtotal), shipping $($co.shipping)"
  $links = (Invoke-RestMethod "$base/v2/online-checkout/payment-links" -Headers $h).payment_links
  $pl = $links | Where-Object { $_.order_id -eq $co.order_id } | Select-Object -First 1
  if ($pl) {
    $chk = $pl.checkout_options.accepted_payment_methods
    Say "test link wallets: apple_pay=$($chk.apple_pay) google_pay=$($chk.google_pay)"
    Invoke-RestMethod -Method Delete "$base/v2/online-checkout/payment-links/$($pl.id)" -Headers $h | Out-Null
    Say 'test link deleted'
  }
} catch { Say "! test checkout failed: $($_.Exception.Message)" }

Remove-Item $secretsFile -Force -ErrorAction SilentlyContinue
$tok = $null; $sig = $null; $vals = $null
Say '== done. SECRETS.txt deleted.'
