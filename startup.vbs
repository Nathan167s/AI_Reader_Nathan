Option Explicit

Dim shell, fso, root, runtimeDir, folder, nodeExe, launcher
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

root = fso.GetParentFolderName(WScript.ScriptFullName)
runtimeDir = fso.BuildPath(root, "runtime")
nodeExe = ""
launcher = fso.BuildPath(root, "launcher.js")

If fso.FolderExists(runtimeDir) Then
  For Each folder In fso.GetFolder(runtimeDir).SubFolders
    If LCase(Left(folder.Name, 5)) = "node-" Then
      If fso.FileExists(fso.BuildPath(folder.Path, "node.exe")) Then
        nodeExe = fso.BuildPath(folder.Path, "node.exe")
      End If
    End If
  Next
End If

If nodeExe <> "" And fso.FileExists(launcher) Then
  shell.CurrentDirectory = root
  shell.Run """" & nodeExe & """ """ & launcher & """ --no-open", 0, False
End If
