' Runs start.js without a window and waits for it, so the scheduled task stays "Running".
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run """C:\Program Files\nodejs\node.exe"" """ & dir & "\start.js""", 0, True
