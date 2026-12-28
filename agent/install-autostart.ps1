# Starts everything when this user logs on to Windows.
# Install: powershell -ExecutionPolicy Bypass -File agent\install-autostart.ps1
# Remove:  Unregister-ScheduledTask -TaskName 'Masjid livestream'
$ErrorActionPreference = 'Stop'
$me = "$env:USERDOMAIN\$env:USERNAME"
$vbs = Join-Path $PSScriptRoot 'start.vbs'
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\wscript.exe" -Argument "`"$vbs`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $me
$principal = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName 'Masjid livestream' -Description 'Screens, dashboard and control for the masjid livestream' `
  -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Select-Object TaskName, State
