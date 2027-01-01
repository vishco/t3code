# Real key events through the Windows input queue. One command per line on stdin, one answer per line.
Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint c, uint t);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public static uint X(byte v) { return (v >= 37 && v <= 40) ? 1u : 0u; }
  public static void D(byte v) { keybd_event(v, (byte)MapVirtualKey(v, 0), X(v), UIntPtr.Zero); }
  public static void U(byte v) { keybd_event(v, (byte)MapVirtualKey(v, 0), 2u | X(v), UIntPtr.Zero); }
  public static string Fg() { var h = GetForegroundWindow(); var s = new StringBuilder(200); GetWindowText(h, s, 200); uint p; GetWindowThreadProcessId(h, out p); return p + " " + h + " " + s; }
}
"@
Add-Type -AssemblyName System.Windows.Forms
[void][K]::SetProcessDPIAware(); [Console]::Out.WriteLine("ready"); [Console]::Out.Flush()
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $a = $line.Split(' ', 2); $v = if ($a.Length -gt 1) { $a[1] } else { '' }
    switch ($a[0]) {
      # combo <mods,...> <vk> <repeats while held> <times> <gap ms>
      'combo' { $p = $v.Split(' '); $m = @($p[0].Split(',') | % { [byte]$_ }); $k = [byte]$p[1]
        for ($t = 0; $t -lt [int]$p[3]; $t++) { $m | % { [K]::D($_) }; Start-Sleep -Milliseconds 20; [K]::D($k); for ($i = 0; $i -lt [int]$p[2]; $i++) { Start-Sleep -Milliseconds 40; [K]::D($k) }; [K]::U($k); $m | % { [K]::U($_) }; Start-Sleep -Milliseconds ([int]$p[4]) } }
      'tap' { [K]::D([byte]$v); Start-Sleep -Milliseconds 40; [K]::U([byte]$v); Start-Sleep -Milliseconds 150 }
      # keys <vk,vk,...> <gap ms>
      'keys' { $p = $v.Split(' '); foreach ($k in $p[0].Split(',')) { [K]::D([byte]$k); Start-Sleep -Milliseconds 8; [K]::U([byte]$k); Start-Sleep -Milliseconds ([int]$p[1]) } }
      # drag <x,y> <x,y;x,y;...> <escape 0|1>
      'drag' { $p = $v.Split(' '); $s = $p[0].Split(','); [void][K]::SetCursorPos([int]$s[0], [int]$s[1]); Start-Sleep -Milliseconds 200; [K]::mouse_event(1,0,0,0,[UIntPtr]::Zero); [K]::mouse_event(2,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 150
        foreach ($q in $p[1].Split(';')) { $s = $q.Split(','); [void][K]::SetCursorPos([int]$s[0], [int]$s[1]); [K]::mouse_event(1,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 35 }
        Start-Sleep -Milliseconds 250; if ($p[2] -eq '1') { [K]::D(27); Start-Sleep -Milliseconds 30; [K]::U(27); Start-Sleep -Milliseconds 250 }; [K]::mouse_event(4,0,0,0,[UIntPtr]::Zero) }
      'move' { $p = $v.Split(' '); [void][K]::SetCursorPos([int]$p[0], [int]$p[1]); [K]::mouse_event(1,1,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 30; [void][K]::SetCursorPos([int]$p[0], [int]$p[1]) }
      'press' { [K]::mouse_event(2,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [K]::mouse_event(4,0,0,0,[UIntPtr]::Zero) }
      'down' { [K]::mouse_event(2,0,0,0,[UIntPtr]::Zero) }
      'up' { [K]::mouse_event(4,0,0,0,[UIntPtr]::Zero) }
      'enter' { [K]::D(13); Start-Sleep -Milliseconds 30; [K]::U(13) }
      'capsstate' { }
      'click' { $p = $v.Split(' '); [void][K]::SetCursorPos([int]$p[0], [int]$p[1]); Start-Sleep -Milliseconds 80; [K]::mouse_event(2,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [K]::mouse_event(4,0,0,0,[UIntPtr]::Zero) }
      'type' { [System.Windows.Forms.SendKeys]::SendWait($v) }
      'front' { if ([K]::GetForegroundWindow() -ne [IntPtr][long]$v) { [K]::D(135); [K]::U(135) }; [void][K]::SetForegroundWindow([IntPtr][long]$v); Start-Sleep -Milliseconds 300 }
    }
    [Console]::Out.WriteLine("ok " + [K]::Fg() + " caps=" + [Console]::CapsLock)
  } catch { [Console]::Out.WriteLine("error " + $_) }
  [Console]::Out.Flush()
}
