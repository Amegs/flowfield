# Creates Flowfield.ico and a "Flowfield" shortcut on the Desktop.
Add-Type -AssemblyName System.Drawing
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ico = Join-Path $dir 'Flowfield.ico'

# Draw a 256x256 icon (gradient orb with a wave) and wrap the PNG in an .ico container
$bmp = New-Object System.Drawing.Bitmap 256, 256
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$rect = New-Object System.Drawing.Rectangle 8, 8, 240, 240
$brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(91,124,255)), ([System.Drawing.Color]::FromArgb(160,92,255)), 45
$g.FillEllipse($brush, $rect)
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), 16
$pen.StartCap = 'Round'; $pen.EndCap = 'Round'
$pts = @(); for ($x = 48; $x -le 208; $x += 4) { $pts += New-Object System.Drawing.PointF $x, (128 + 34 * [Math]::Sin(($x - 48) / 160 * 2 * [Math]::PI)) }
$g.DrawLines($pen, [System.Drawing.PointF[]]$pts)
$g.Dispose()
$ms = New-Object System.IO.MemoryStream
$bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
$png = $ms.ToArray()
$fs = [System.IO.File]::Create($ico); $bw = New-Object System.IO.BinaryWriter $fs
$bw.Write([UInt16]0); $bw.Write([UInt16]1); $bw.Write([UInt16]1)
$bw.Write([Byte]0); $bw.Write([Byte]0); $bw.Write([Byte]0); $bw.Write([Byte]0)
$bw.Write([UInt16]1); $bw.Write([UInt16]32); $bw.Write([UInt32]$png.Length); $bw.Write([UInt32]22)
$bw.Write($png); $bw.Close()

$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edge)) { $edge = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" }
$url = 'file:///' + ((Join-Path $dir 'index.html') -replace '\\', '/')
$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Flowfield.lnk'
$sh = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$sh.TargetPath = $edge
$sh.Arguments = "--app=`"$url`" --window-size=1200,820"
$sh.IconLocation = $ico
$sh.Description = 'Flowfield - focus, relax, meditate and sleep music'
$sh.Save()
"Shortcut created: $lnk"
