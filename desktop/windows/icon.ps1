param([Parameter(Mandatory)][string]$OutputFile)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$bitmap = New-Object System.Drawing.Bitmap 64,64
$canvas = [Drawing.Graphics]::FromImage($bitmap)
$canvas.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
foreach ($corner in @(@(1,1,180),@(39,1,270),@(39,39,0),@(1,39,90))) {
    $path.AddArc($corner[0],$corner[1],24,24,$corner[2],90)
}
$path.CloseFigure()
$bg = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#122829'))
$canvas.FillPath($bg,$path)
$pen = New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml('#69E6BD')),5
$pen.StartCap = $pen.EndCap = [Drawing.Drawing2D.LineCap]::Round
foreach ($pair in @(@(20,44),@(44,20))) {
    $y = $pair[1]
    $canvas.DrawBezier($pen,11,$pair[0],38,$pair[0],27,$y,52,$y)
    $canvas.DrawLine($pen,46,($y-6),52,$y)
    $canvas.DrawLine($pen,46,($y+6),52,$y)
}
$stream = [IO.File]::Create($OutputFile)
try {
    $icon = [Drawing.Icon]::FromHandle($bitmap.GetHicon())
    $icon.Save($stream)
    $icon.Dispose()
} finally {
    $stream.Dispose()
    $canvas.Dispose()
    $bitmap.Dispose()
    $pen.Dispose()
    $path.Dispose()
    $bg.Dispose()
}
