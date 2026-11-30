param(
  [int]$Port = 8080
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$DataDir = Join-Path $Root "data"
$DbFile = Join-Path $DataDir "db.json"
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

$Listener = New-Object System.Net.HttpListener
$Prefix = "http://localhost:$Port/"
$Listener.Prefixes.Add($Prefix)
$Listener.Start()

Write-Host "6-maktab (V.K. Rentgen) veb-sahifasi işga tuşdi: $Prefix" -ForegroundColor Green
Write-Host "Admin panel: ${Prefix}admin/#stat" -ForegroundColor Cyan

try {
  while ($Listener.IsListening) {
    $Context = $Listener.GetContext()
    $Req = $Context.Request
    $Res = $Context.Response
    $Path = $Req.Url.AbsolutePath

    try {
      if ($Path -eq "/api/state") {
        if ($Req.HttpMethod -eq "GET") {
          if (Test-Path $DbFile) {
            $Bytes = [System.IO.File]::ReadAllBytes($DbFile)
            $Res.ContentType = "application/json; charset=utf-8"
            $Res.StatusCode = 200
            $Res.OutputStream.Write($Bytes, 0, $Bytes.Length)
          } else {
            $Empty = [System.Text.Encoding]::UTF8.GetBytes("null")
            $Res.ContentType = "application/json; charset=utf-8"
            $Res.StatusCode = 200
            $Res.OutputStream.Write($Empty, 0, $Empty.Length)
          }
        } elseif ($Req.HttpMethod -eq "POST") {
          $Reader = New-Object System.IO.StreamReader($Req.InputStream, [System.Text.Encoding]::UTF8)
          $Body = $Reader.ReadToEnd()
          $Reader.Close()
          [System.IO.File]::WriteAllText($DbFile, $Body, [System.Text.Encoding]::UTF8)
          $Ok = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true}')
          $Res.ContentType = "application/json; charset=utf-8"
          $Res.StatusCode = 200
          $Res.OutputStream.Write($Ok, 0, $Ok.Length)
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
        $NotFound = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
        $Res.OutputStream.Write($NotFound, 0, $NotFound.Length)
      }
    } catch {
      $Res.StatusCode = 500
    } finally {
      try { $Res.Close() } catch {}
    }
  }
} finally {
  $Listener.Stop()
}
