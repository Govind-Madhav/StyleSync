Set-Location "$PSScriptRoot\..\code\frontend\flutter"
$env:PUB_CACHE = "$PSScriptRoot\..\.pub-cache"
& "C:\flutter_windows_3.41.6-stable\flutter\bin\flutter.bat" run -d windows
