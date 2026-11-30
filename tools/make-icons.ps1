Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'assets'
New-Item -ItemType Directory -Force -Path $out | Out-Null

function New-Icon {
  param([int]$Size, [string]$File, [switch]$Maskable)

  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  $cream = [System.Drawing.ColorTranslator]::FromHtml('#FAF5EF')
  $terra = [System.Drawing.ColorTranslator]::FromHtml('#B4552F')

  $creamBrush = New-Object System.Drawing.SolidBrush($cream)
  $terraBrush = New-Object System.Drawing.SolidBrush($terra)

  if ($Maskable) {
    $g.FillRectangle($terraBrush, 0, 0, $Size, $Size)
  } else {
    $g.FillRectangle($creamBrush, 0, 0, $Size, $Size)
    $r = [double]$Size * 0.345
    $g.FillEllipse($terraBrush, [float]($Size / 2 - $r), [float]($Size / 2 - $r), [float](2 * $r), [float](2 * $r))
  }

  $needle = New-Object System.Drawing.Pen($cream, [float]($Size * 0.05))
  $needle.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $needle.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawLine($needle, [float]($Size * 0.35), [float]($Size * 0.66), [float]($Size * 0.64), [float]($Size * 0.37))

  $thread = New-Object System.Drawing.Pen($cream, [float]($Size * 0.022))
  $thread.DashPattern = @(2.2, 1.8)
  $thread.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $thread.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddBezier(
    [float]($Size * 0.62), [float]($Size * 0.70),
    [float]($Size * 0.53), [float]($Size * 0.63),
    [float]($Size * 0.65), [float]($Size * 0.53),
    [float]($Size * 0.47), [float]($Size * 0.47)
  )
  $g.DrawPath($thread, $path)

  $hole = New-Object System.Drawing.SolidBrush($terra)
  $g.FillEllipse($hole, [float]($Size * 0.605), [float]($Size * 0.365), [float]($Size * 0.048), [float]($Size * 0.072))

  $bmp.Save((Join-Path $out $File), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

New-Icon -Size 512 -File 'icon-512.png'
New-Icon -Size 192 -File 'icon-192.png'
New-Icon -Size 512 -File 'icon-maskable-512.png' -Maskable
New-Icon -Size 180 -File 'apple-touch-icon.png'

Get-ChildItem $out | Select-Object Name, Length
