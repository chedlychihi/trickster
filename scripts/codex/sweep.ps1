# Kills every process whose working folder or command line is under one of the folders in $env:TRICKSTER_SWEEP (";"
# separated), except the caller (pid in $env:TRICKSTER_SWEEP_CALLER) and its ancestors. Windows has no cwd in Win32_Process: it is read from the process's PEB (x64, same user; others skipped).
# a failed step must fail the script: else a sweep that killed nothing reads as done (#979)
$ErrorActionPreference = 'Stop'
# never autoload: without PSModuleAnalysisCachePath (our lanes drop it) GitHub's Windows searched PSModulePath for 12 to 24 s per sweep, by full path 0.2 s (#1185)
$PSModuleAutoLoadingPreference = 'None'
foreach ($m in 'Microsoft.PowerShell.Utility', 'Microsoft.PowerShell.Management', 'CimCmdlets') { Import-Module "$PSHOME\Modules\$m" }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Cwd {
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern bool ReadProcessMemory(IntPtr h, IntPtr addr, byte[] buf, IntPtr size, out IntPtr read);
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr h, int cls, byte[] info, int len, out int ret);
  static byte[] Read(IntPtr h, long addr, int size) {
    byte[] b = new byte[size]; IntPtr n;
    return ReadProcessMemory(h, (IntPtr)addr, b, (IntPtr)size, out n) ? b : null;
  }
  public static string Get(int pid) {
    IntPtr h = OpenProcess(0x0410, false, pid);
    if (h == IntPtr.Zero) return null;
    try {
      byte[] pbi = new byte[48]; int r;
      if (NtQueryInformationProcess(h, 0, pbi, 48, out r) != 0) return null;
      byte[] pp = Read(h, BitConverter.ToInt64(pbi, 8) + 0x20, 8);
      if (pp == null) return null;
      byte[] us = Read(h, BitConverter.ToInt64(pp, 0) + 0x38, 16);
      if (us == null) return null;
      int len = BitConverter.ToUInt16(us, 0);
      if (len == 0) return null;
      byte[] s = Read(h, BitConverter.ToInt64(us, 8), len);
      return s == null ? null : System.Text.Encoding.Unicode.GetString(s);
    } finally { CloseHandle(h); }
  }
}
'@
$roots = @($env:TRICKSTER_SWEEP -split ';' | Where-Object { $_ } | ForEach-Object { $_.TrimEnd('\').ToLowerInvariant() })
$under = { param($text) if (-not $text) { return $false }; $low = $text.ToLowerInvariant().TrimEnd('\'); foreach ($r in $roots) { if ($low -eq $r -or $low.StartsWith($r + '\')) { return $true } }; return $false }
$all = @(Get-CimInstance Win32_Process)
$byId = @{}
foreach ($p in $all) { $byId[[int]$p.ProcessId] = $p }
$keep = @{ ([int]$PID) = $true }
$at = $byId[[int]$env:TRICKSTER_SWEEP_CALLER]
while ($at) {
  $keep[[int]$at.ProcessId] = $true
  $parent = $byId[[int]$at.ParentProcessId]
  # a "parent" younger than its child only reuses a dead parent's pid
  if (-not $parent -or $keep[[int]$parent.ProcessId] -or $parent.CreationDate -gt $at.CreationDate) { break }
  $at = $parent
}
foreach ($p in $all) {
  if ($keep[[int]$p.ProcessId] -or $p.ProcessId -le 4) { continue }
  $hit = & $under ([Cwd]::Get([int]$p.ProcessId))
  if (-not $hit -and $p.CommandLine) { $low = $p.CommandLine.ToLowerInvariant(); foreach ($r in $roots) { if ($low.Contains($r + '\')) { $hit = $true } } }
  if ($hit) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
}
