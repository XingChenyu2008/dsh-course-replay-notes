param([string]$OutDir = (Join-Path $PSScriptRoot 'fixtures'))

Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

function New-Slide {
  param([string]$Name, [scriptblock]$Paint)
  $bmp = [System.Drawing.Bitmap]::new(1280, 720)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear([System.Drawing.Color]::FromArgb(239, 245, 238))
  & $Paint $g
  $path = Join-Path $OutDir "$Name.png"
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

function Draw-Text {
  param($G, [string]$Text, [float]$Px, [float]$X, [float]$Y, [string]$Color = '#17231d', [switch]$Bold, [string]$Family = 'Microsoft YaHei')
  $style = if ($Bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
  $brush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($Color))
  $fontObj = [System.Drawing.Font]::new($Family, $Px, $style, [System.Drawing.GraphicsUnit]::Pixel)
  $G.DrawString($Text, $fontObj, $brush, $X, $Y)
  $fontObj.Dispose()
  $brush.Dispose()
}

function Draw-Box {
  param($G, [float]$X, [float]$Y, [float]$W, [float]$H, [string]$Color)
  $brush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($Color))
  $G.FillRectangle($brush, $X, $Y, $W, $H)
  $brush.Dispose()
}

New-Slide 'slide-01' {
  param($g)
  Draw-Box $g 0 0 1280 18 '#2e6b58'
  Draw-Box $g 90 240 12 190 '#b94138'
  Draw-Text $g '军事理论' 102 140 220 '#1d3f35' -Bold
  Draw-Text $g '课堂回放 · 考前复习示例' 38 145 370 '#52645d'
  Draw-Text $g '以下内容为合成测试课件，仅用于验证插件。' 26 145 580 '#68776f'
}

New-Slide 'slide-02' {
  param($g)
  Draw-Box $g 0 0 1280 16 '#2e6b58'
  Draw-Text $g '毛泽东军事思想' 52 70 48 '#b32f2b' -Bold
  Draw-Text $g 'MAO ZE DONG JUN SHI SI XIANG' 30 72 122 '#3a7366' -Family 'Arial'
  Draw-Text $g '（二）' 34 1020 80 '#2c453b' -Bold
  Draw-Box $g 70 190 550 300 '#c9d8d1'
  Draw-Box $g 650 190 260 140 '#d8c4a3'
  Draw-Box $g 930 190 280 140 '#b8c4d8'
  Draw-Box $g 650 350 260 140 '#e0b7a7'
  Draw-Box $g 930 350 280 140 '#c4d8b8'
  Draw-Text $g '实事求是' 42 650 225 '#253a31' -Bold
  Draw-Text $g '一切从实际出发' 31 650 380 '#253a31'
  Draw-Text $g '图片示意区域' 27 950 230 '#253a31'
  Draw-Text $g '一、科学含义和历史地位' 39 70 590 '#b32f2b' -Bold
}

New-Slide 'slide-03' {
  param($g)
  Draw-Box $g 0 0 1280 16 '#2e6b58'
  Draw-Text $g '毛泽东军事思想' 52 70 48 '#b32f2b' -Bold
  Draw-Text $g 'MAO ZE DONG JUN SHI SI XIANG' 30 72 122 '#3a7366' -Family 'Arial'
  Draw-Text $g '（二）' 34 1020 80 '#2c453b' -Bold
  Draw-Box $g 70 190 550 300 '#c9d8d1'
  Draw-Box $g 650 190 260 140 '#d8c4a3'
  Draw-Box $g 930 190 280 140 '#b8c4d8'
  Draw-Box $g 650 350 260 140 '#e0b7a7'
  Draw-Box $g 930 350 280 140 '#c4d8b8'
  Draw-Text $g '实事求是' 42 650 225 '#253a31' -Bold
  Draw-Text $g '一切从实际出发' 31 650 380 '#253a31'
  Draw-Text $g '图片示意区域' 27 950 230 '#253a31'
  Draw-Text $g '一、科学含义和历史地位' 39 70 590 '#b32f2b' -Bold
  Draw-Text $g '理论联系实际，在实践中检验和发展真理。' 32 70 654 '#253a31'
}

New-Slide 'slide-04' {
  param($g)
  Draw-Box $g 0 0 1280 16 '#2e6b58'
  Draw-Text $g '重要概念对比' 54 70 52 '#1d3f35' -Bold
  Draw-Box $g 80 190 530 330 '#dbe9e2'
  Draw-Box $g 660 190 530 330 '#f0e4c9'
  Draw-Text $g '人民战争' 46 120 225 '#1e5c4a' -Bold
  Draw-Text $g '军民一致、军政一致' 34 120 325 '#243a31'
  Draw-Text $g '依靠广大人民群众' 34 120 390 '#243a31'
  Draw-Text $g '战争与政治' 46 700 225 '#855122' -Bold
  Draw-Text $g '战争是政治的继续' 34 700 325 '#423624'
  Draw-Text $g '政治目的决定军事行动' 34 700 390 '#423624'
  Draw-Text $g '思考：如何理解政治目的与军事行动的关系？' 32 80 600 '#7a352e'
}

New-Slide 'slide-05' {
  param($g)
  Draw-Box $g 0 0 1280 16 '#2e6b58'
  Draw-Text $g '本讲小结' 56 70 52 '#1d3f35' -Bold
  Draw-Text $g '01  科学含义：从实际出发研究战争与军事问题' 38 100 225 '#203d33'
  Draw-Text $g '02  历史地位：在长期实践中形成与发展' 38 100 320 '#203d33'
  Draw-Text $g '03  学习方法：把握概念、关系与实践要求' 38 100 415 '#203d33'
  Draw-Box $g 100 545 1080 4 '#a6bdb0'
  Draw-Text $g 'Practice → Theory → Practice' 34 100 590 '#2e6b58' -Family 'Arial'
}

Write-Output "Created fixture slides in $OutDir"
