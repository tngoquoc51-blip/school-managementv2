# Kiểm thử nhanh API Kế toán (CHỈ ĐỌC – không ghi gì vào database).
# Chạy trong PowerShell:  .\smoke.ps1      (hoặc: .\smoke.ps1 -Base "http://localhost:8000/api/v1/accountantbilling")
param([string]$Base = "http://localhost:8000/api/v1/accountantbilling")
$ErrorActionPreference = "Continue"
$script:ok = 0; $script:bad = 0

function Hit([string]$Path, [switch]$Csv) {
    try {
        $r = Invoke-WebRequest -UseBasicParsing -Uri ($Base + $Path) -Headers @{ Accept = "application/json" } -TimeoutSec 60
        if ($Csv) { Write-Host ("[OK]   {0}  ({1} byte)" -f $Path, $r.Content.Length) -ForegroundColor Green; $script:ok++; return $null }
        $j = $r.Content | ConvertFrom-Json
        Write-Host ("[OK]   {0}" -f $Path) -ForegroundColor Green; $script:ok++
        return $j.data
    } catch {
        $msg = $_.Exception.Message
        try {
            $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $body = $sr.ReadToEnd(); $jj = $body | ConvertFrom-Json
            if ($jj.message) { $msg = $jj.message }
        } catch {}
        Write-Host ("[LỖI]  {0}`n       -> {1}" -f $Path, $msg) -ForegroundColor Red; $script:bad++
        return $null
    }
}
function Rows($d) { if ($null -eq $d) { return @() } if ($d.items) { return @($d.items) } if ($d -is [array]) { return $d } return @() }

Write-Host "== Kiểm thử API: $Base ==" -ForegroundColor Cyan
Hit "/meta" | Out-Null
Hit "/notifications" | Out-Null

$st = Rows (Hit "/students?per_page=5")
Hit "/students?status=overdue&per_page=5" | Out-Null
Hit "/students/export" -Csv | Out-Null
if ($st.Count -eq 0) { Write-Host "Không có học sinh nào -> bỏ qua các bước theo học sinh" -ForegroundColor Yellow }
else {
    $sid = $st[0].id
    Write-Host "-- Dùng học sinh id=$sid ($($st[0].full_name)) --" -ForegroundColor Cyan
    Hit "/students/$sid" | Out-Null
    $inv = Rows (Hit "/students/$sid/invoices")
    Hit "/students/$sid/wallet" | Out-Null
    Hit "/students/$sid/timeline" | Out-Null
    $pay = Rows (Hit "/students/$sid/payments")
    Hit "/students/$sid/waivers" | Out-Null
    Hit "/students/$sid/debt-notes" | Out-Null
    Hit "/students/$sid/reminders" | Out-Null
    Hit "/students/$sid/disputes" | Out-Null
    if ($inv.Count -gt 0) { Hit "/invoices/$($inv[0].id)" | Out-Null }
    if ($pay.Count -gt 0) { Hit "/payments/$($pay[0].id)/receipt" | Out-Null }
    Hit "/refunds/lookup/students?q=$([uri]::EscapeDataString($st[0].full_name.Split(' ')[-1]))" | Out-Null
    Hit "/refunds/lookup/students/$sid/payments" | Out-Null
}

$rf = Rows (Hit "/refunds?per_page=5")
Hit "/refunds?status=pending" | Out-Null
Hit "/refunds?status=paid&reason=overpaid" | Out-Null
Hit "/refunds/export" -Csv | Out-Null
if ($rf.Count -gt 0) { Hit "/refunds/$($rf[0].id)" | Out-Null; Hit "/refunds/$($rf[0].id)/voucher" | Out-Null }

Write-Host ""
$color = "Green"; if ($script:bad -gt 0) { $color = "Red" }
Write-Host ("KẾT QUẢ: {0} thành công, {1} lỗi" -f $script:ok, $script:bad) -ForegroundColor $color
Write-Host "Nếu có dòng [LỖI], chụp màn hình gửi lại để được sửa."
