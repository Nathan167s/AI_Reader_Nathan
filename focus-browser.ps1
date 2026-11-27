$ErrorActionPreference = 'SilentlyContinue'

Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public class PageNestFocus {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool attach);
  public static IntPtr FindPageNestWindow() {
    IntPtr found = IntPtr.Zero;
    EnumWindows(delegate(IntPtr hWnd, IntPtr lParam) {
      if (!IsWindowVisible(hWnd)) return true;
      StringBuilder text = new StringBuilder(512);
      GetWindowText(hWnd, text, text.Capacity);
      string title = text.ToString();
      if (title.IndexOf("PageNest", StringComparison.OrdinalIgnoreCase) >= 0 ||
          title.IndexOf("页间", StringComparison.OrdinalIgnoreCase) >= 0) {
        found = hWnd;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static void ForceForeground(IntPtr hWnd) {
    IntPtr foreground = GetForegroundWindow();
    uint foregroundPid;
    uint targetPid;
    uint foregroundThread = GetWindowThreadProcessId(foreground, out foregroundPid);
    uint targetThread = GetWindowThreadProcessId(hWnd, out targetPid);
    ShowWindow(hWnd, 9);
    if (foregroundThread != 0 && targetThread != 0 && foregroundThread != targetThread) {
      AttachThreadInput(foregroundThread, targetThread, true);
    }
    SetTopmost(hWnd, true);
    BringWindowToTop(hWnd);
    SetForegroundWindow(hWnd);
    if (foregroundThread != 0 && targetThread != 0 && foregroundThread != targetThread) {
      AttachThreadInput(foregroundThread, targetThread, false);
    }
  }
  public static void SetTopmost(IntPtr hWnd, bool topmost) {
    SetWindowPos(hWnd, new IntPtr(topmost ? -1 : -2), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040);
  }
}
'@

for ($i = 0; $i -lt 30; $i++) {
  $hwnd = [PageNestFocus]::FindPageNestWindow()
  if ($hwnd -ne [IntPtr]::Zero) {
    [PageNestFocus]::ForceForeground($hwnd)
    Start-Sleep -Seconds 8
    [PageNestFocus]::SetTopmost($hwnd, $false)
    exit 0
  }
  Start-Sleep -Milliseconds 500
}

exit 1
