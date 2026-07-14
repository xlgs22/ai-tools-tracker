Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir

ports = Array(3456, 3457, 3458, 3459, 3460)
For Each p In ports
  sh.Run "cmd /c for /f ""tokens=5"" %a in ('netstat -ano ^| findstr :" & p & " ^| findstr LISTENING') do taskkill /F /PID %a 2>nul", 0, True
Next

WScript.Sleep 800

If Not fso.FolderExists(dir & "\logs") Then
  fso.CreateFolder dir & "\logs"
End If

sh.Run "cmd /c node server.js > logs\server.log 2>&1", 0, False

WScript.Sleep 1200
sh.Run "http://localhost:3456", 1, False
