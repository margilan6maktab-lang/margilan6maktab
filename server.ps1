param(
  [int]$Port = 8080
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$DataDir = Join-Path $Root "data"
$DbFile = Join-Path $DataDir "db.json"
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
if (!(Test-Path $DataDir)) { New-Item -ItemType Directory -Path $DataDir -Force | Out-Null }

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".png"  = "image/png"
  ".webp" = "image/webp"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
  ".mp4"  = "video/mp4"
  ".mov"  = "video/quicktime"
  ".webm" = "video/webm"
}

$Prefix = "http://localhost:$Port/"
$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add($Prefix)
try {
  $Listener.Prefixes.Add("http://127.0.0.1:$Port/")
  $Listener.Start()
} catch {
  try { $Listener.Close() } catch {}
  $Listener = New-Object System.Net.HttpListener
  $Listener.Prefixes.Add($Prefix)
  $Listener.Start()
}

Write-Host "6-maktab (V.K. Rentgen) veb-sahifasi ishga tushdi: $Prefix" -ForegroundColor Green
Write-Host "Admin panel: ${Prefix}admin/#stat" -ForegroundColor Cyan

try {
  while ($Listener.IsListening) {
    $Context = $Listener.GetContext()
    $Req = $Context.Request
    $Res = $Context.Response
    $Path = $Req.Url.AbsolutePath

    try {
      if ($Path -eq "/api/state") {
        $Res.Headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        $Res.Headers["Pragma"] = "no-cache"
        $Res.Headers["X-Storage-Mode"] = "file"
        $Res.Headers["X-Storage-Persistent"] = "true"

        if ($Req.HttpMethod -eq "OPTIONS") {
          $Res.StatusCode = 204
        } elseif ($Req.HttpMethod -eq "GET") {
          if (Test-Path $DbFile) {
            $Text = [System.IO.File]::ReadAllText($DbFile, [System.Text.Encoding]::UTF8).TrimStart([char]0xFEFF)
            $Bytes = $Utf8NoBom.GetBytes($Text)
            $Res.ContentType = "application/json; charset=utf-8"
            $Res.StatusCode = 200
            $Res.OutputStream.Write($Bytes, 0, $Bytes.Length)
          } else {
            $Empty = $Utf8NoBom.GetBytes("null")
            $Res.ContentType = "application/json; charset=utf-8"
            $Res.StatusCode = 200
            $Res.OutputStream.Write($Empty, 0, $Empty.Length)
          }
        } elseif ($Req.HttpMethod -eq "POST" -or $Req.HttpMethod -eq "PUT") {
          $Reader = New-Object System.IO.StreamReader($Req.InputStream, [System.Text.Encoding]::UTF8)
          $Body = $Reader.ReadToEnd()
          $Reader.Close()
          $CleanBody = $Body.TrimStart([char]0xFEFF).Trim()
          if ([string]::IsNullOrWhiteSpace($CleanBody) -or -not ($CleanBody.StartsWith("{") -and $CleanBody.EndsWith("}"))) {
            $Err = $Utf8NoBom.GetBytes('{"ok":false,"error":"Invalid JSON state payload"}')
            $Res.ContentType = "application/json; charset=utf-8"
            $Res.StatusCode = 400
            $Res.OutputStream.Write($Err, 0, $Err.Length)
          } else {
            $TempFile = "$DbFile.tmp"
            [System.IO.File]::WriteAllText($TempFile, $CleanBody, $Utf8NoBom)
            [System.IO.File]::Copy($TempFile, $DbFile, $true)
            Remove-Item $TempFile -Force -ErrorAction SilentlyContinue
            $Ok = $Utf8NoBom.GetBytes('{"ok":true,"persistent":true,"storage":"file"}')
            $Res.ContentType = "application/json; charset=utf-8"
            $Res.StatusCode = 200
            $Res.OutputStream.Write($Ok, 0, $Ok.Length)
          }
        } else {
          $Res.StatusCode = 405
        }
        $Res.Close()
        continue
      }

      if ($Path -eq "/" -or $Path -eq "") {
        $RelPath = "index.html"
      } elseif ($Path -eq "/admin") {
        $Res.StatusCode = 302
        $Res.RedirectLocation = "/admin/"
        $Res.Close()
        continue
      } elseif ($Path -eq "/admin/") {
        $RelPath = "admin\index.html"
      } else {
        $RelPath = $Path.TrimStart('/') -replace '/', '\'
      }

      $FullPath = Join-Path $Root $RelPath
      if (Test-Path $FullPath -PathType Container) {
        $FullPath = Join-Path $FullPath "index.html"
      }

      if (Test-Path $FullPath -PathType Leaf) {
        $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
        $Res.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
        $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
        $Res.StatusCode = 200
        $Res.OutputStream.Write($Bytes, 0, $Bytes.Length)
      } else {
        $Res.StatusCode = 404
        $NotFound = $Utf8NoBom.GetBytes("404 Not Found")
        $Res.OutputStream.Write($NotFound, 0, $NotFound.Length)
      }
    } catch {
      $Res.StatusCode = 500
      try {
        $ErrBytes = $Utf8NoBom.GetBytes('{"ok":false,"error":"Internal server error"}')
        $Res.ContentType = "application/json; charset=utf-8"
        $Res.OutputStream.Write($ErrBytes, 0, $ErrBytes.Length)
      } catch {}
    } finally {
      try { $Res.Close() } catch {}
    }
  }
} finally {
  $Listener.Stop()
}
