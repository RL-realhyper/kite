using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Threading;
using Microsoft.Win32;

namespace KiteSetup
{
    internal sealed class Installed
    {
        private const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\";
        private const string StartKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        private const string ApplicationFolder = "Application";
        private const long SpaceNeeded = 1L << 30;
        private const uint CloseEvenIfStuck = 1;
        private const int Patience = 30;
        private static readonly TimeSpan LongestWait = TimeSpan.FromHours(20);
        private const int MostFailures = 3;
        private static readonly string[] NotNeededToRun = { "eventlog_provider.dll", "chrome_wer.dll", "vk_swiftshader_icd.json" };

        internal readonly string Folder;

        private Installed(string folder) { Folder = folder; }

        internal string Home { get { return Path.GetDirectoryName(Folder); } }
        internal string Program { get { return Path.Combine(Folder, "chrome.exe"); } }
        internal bool IsRunning { get { return Running().Length > 0; } }
        internal bool WasReopened { get; private set; }

        internal static Installed Find()
        {
            string known = null;
            using (RegistryKey key = Registry.CurrentUser.OpenSubKey(UninstallKey + Product.Name))
            {
                if (key != null) known = key.GetValue("InstallLocation") as string;
            }
            string usual = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Product.Name, ApplicationFolder);
            foreach (string folder in new[] { known, usual })
            {
                if (!string.IsNullOrEmpty(folder) && File.Exists(Path.Combine(folder, "chrome.exe"))) return new Installed(folder.TrimEnd('\\'));
            }
            return null;
        }

        internal static string HomeIn(string picked)
        {
            string folder = Path.GetFullPath(picked);
            return Path.GetFileName(folder.TrimEnd('\\')).Equals(Product.Name, StringComparison.OrdinalIgnoreCase)
                ? folder.TrimEnd('\\')
                : Path.Combine(folder, Product.Name);
        }

        internal string ProblemWith(string home)
        {
            if (home.StartsWith(@"\\")) return "Kite can’t live on a network drive. Choose a folder on this computer.";
            if (Same(home, Home)) return "Kite is already in that folder.";
            if (Inside(home, Folder)) return "That folder is part of Kite itself. Choose another one.";
            if (Directory.Exists(Path.Combine(home, ApplicationFolder))) return "There’s already something called Application in " + home + ". Choose another folder.";
            DriveInfo drive = new DriveInfo(Path.GetPathRoot(home));
            if (!drive.IsReady || drive.DriveType == DriveType.Network || drive.DriveType == DriveType.CDRom || drive.DriveFormat != "NTFS") return "That drive can’t hold Kite. Choose one formatted as NTFS.";
            if (drive.AvailableFreeSpace < SpaceNeeded) return "That drive needs 1 GB of free space for Kite.";
            return null;
        }

        internal Outcome Update(Payload payload, Action<double> report)
        {
            Close();
            return ReplaceSameVersion("", payload, report);
        }

        internal Outcome UpdateNow(string arguments, Payload payload)
        {
            return ReplaceSameVersion(arguments, payload, delegate { });
        }

        internal Outcome UpdateWhenClosed(string arguments, Payload payload, Func<bool> isOutdated)
        {
            DateTime latest = DateTime.UtcNow + LongestWait;
            for (int failures = 0; ;)
            {
                while (IsRunning && DateTime.UtcNow < latest) Thread.Sleep(2000);
                if (isOutdated()) return Failed("A newer update is already waiting.");
                Outcome outcome = UpdateNow(arguments, payload);
                if (outcome.Replaced) return outcome;
                bool reopened = IsRunning;
                WasReopened |= reopened;
                if (!reopened) failures++;
                if (outcome.IsFinal || failures == MostFailures || DateTime.UtcNow >= latest) return outcome;
            }
        }

        private Outcome ReplaceSameVersion(string arguments, Payload payload, Action<double> report)
        {
            string[] before = VersionFolders();
            Dictionary<string, string> aside = MakeVersionsDiffer();
            Outcome outcome = payload.Install(arguments, report);
            outcome.Replaced = outcome.Worked && (!aside.Values.Any(File.Exists) || VersionFolders().Except(before).Any());
            if (outcome.Replaced) return outcome;
            foreach (KeyValuePair<string, string> file in aside)
            {
                try { if (File.Exists(file.Value) && !File.Exists(file.Key)) File.Move(file.Value, file.Key); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
            return outcome;
        }

        private Dictionary<string, string> MakeVersionsDiffer()
        {
            Dictionary<string, string> aside = new Dictionary<string, string>();
            foreach (string folder in VersionFolders())
            {
                foreach (string file in NotNeededToRun.Select(name => Path.Combine(folder, name)).Where(File.Exists))
                {
                    string kept = file + "." + Guid.NewGuid().ToString("N");
                    try
                    {
                        File.Move(file, kept);
                        aside.Add(file, kept);
                        break;
                    }
                    catch (IOException) { }
                    catch (UnauthorizedAccessException) { }
                }
            }
            return aside;
        }

        internal Outcome Repair(Payload payload, Action<double> report)
        {
            Close();
            Dictionary<string, string> aside = new Dictionary<string, string>();
            Outcome outcome = null;
            try
            {
                foreach (string folder in VersionFolders())
                {
                    string kept = folder + "-" + Guid.NewGuid().ToString("N");
                    SetAside(folder, kept);
                    aside.Add(folder, kept);
                }
                outcome = payload.Install("", report);
            }
            catch (IOException) { outcome = StillOpen(); }
            catch (UnauthorizedAccessException) { outcome = StillOpen(); }
            finally
            {
                foreach (KeyValuePair<string, string> folder in aside)
                {
                    if (outcome != null && outcome.Worked) Remove(folder.Value);
                    else if (!Directory.Exists(folder.Key)) Directory.Move(folder.Value, folder.Key);
                }
            }
            return outcome;
        }

        internal Outcome MoveTo(string home, Payload payload, Action<double> report)
        {
            string problem = ProblemWith(home);
            if (problem != null) return Failed(problem);
            bool made = !Directory.Exists(home);
            string folder = Path.Combine(home, ApplicationFolder);
            try { Prepare(home); }
            catch (UnauthorizedAccessException) { return Failed("Windows only lets an administrator put programs there. Choose another folder."); }
            catch (IOException reason) { return Failed(reason.Message); }

            Close();
            Outcome outcome = payload.Install("--do-not-launch-chrome --kite-folder=\"" + folder + "\"", report);
            string program = Path.Combine(folder, "chrome.exe");
            if (!outcome.Worked || !File.Exists(program))
            {
                if (made) RemoveIfEmpty(home);
                return outcome.Worked ? Failed("Kite could not be moved, so it stayed where it was.") : outcome;
            }
            PointShortcutsTo(folder);
            PointStartTo(folder);
            if (!Remove(Folder)) outcome.Reason = "A few old files are still in " + Folder + ". You can delete that folder.";
            RemoveIfEmpty(Home);
            return outcome;
        }

        internal Outcome Uninstall(bool erase)
        {
            string setup = VersionFolders().Select(folder => Path.Combine(folder, "Installer", "setup.exe")).LastOrDefault(File.Exists);
            if (setup == null) return Failed("Kite’s uninstaller is missing. Choose Repair first, then uninstall.");
            Close();
            try
            {
                string options = "--uninstall --force-uninstall" + (erase ? " --delete-profile" : "");
                using (Process process = Process.Start(new ProcessStartInfo(setup, options) { UseShellExecute = false, WorkingDirectory = Path.GetTempPath() }))
                {
                    process.WaitForExit();
                    for (int tries = 0; File.Exists(Program) && tries < 20; tries++) Thread.Sleep(250);
                    return File.Exists(Program)
                        ? new Outcome { Code = process.ExitCode, Reason = "Kite could not be uninstalled. Restart the computer and try again." }
                        : new Outcome { Worked = true };
                }
            }
            catch (Win32Exception reason) { return Failed(reason.Message); }
        }

        internal bool IsOpen { get { return Windows().Length > 0; } }

        private static Outcome Failed(string reason) { return new Outcome { Code = 1, Reason = reason }; }

        private static Outcome StillOpen() { return Failed("Some of Kite’s files are still in use. Close Kite, then try again."); }

        private static bool Same(string a, string b)
        {
            return a.TrimEnd('\\').Equals(b.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);
        }

        private static bool Inside(string folder, string parent)
        {
            return (folder.TrimEnd('\\') + "\\").StartsWith(parent.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase);
        }

        private string[] VersionFolders()
        {
            Version version;
            return Directory.GetDirectories(Folder)
                .Where(folder => Version.TryParse(Path.GetFileName(folder), out version))
                .OrderBy(folder => Version.Parse(Path.GetFileName(folder)))
                .ToArray();
        }

        private static void Prepare(string home)
        {
            if (!Directory.Exists(home))
            {
                DirectorySecurity rules = new DirectorySecurity();
                rules.SetAccessRuleProtection(true, false);
                SecurityIdentifier[] trusted =
                {
                    WindowsIdentity.GetCurrent().User,
                    new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null),
                    new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null)
                };
                foreach (SecurityIdentifier who in trusted)
                {
                    rules.AddAccessRule(new FileSystemAccessRule(who, FileSystemRights.FullControl, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
                }
                Directory.CreateDirectory(home, rules);
            }
            string trial = Path.Combine(home, Guid.NewGuid().ToString("N"));
            File.WriteAllText(trial, "");
            File.Delete(trial);
        }

        private void SetAside(string folder, string kept)
        {
            for (int tries = 1; ; tries++)
            {
                try
                {
                    Directory.Move(folder, kept);
                    return;
                }
                catch (IOException) { if (tries == Patience) throw; }
                catch (UnauthorizedAccessException) { if (tries == Patience) throw; }
                Thread.Sleep(500);
                Close();
            }
        }

        private static bool Remove(string folder)
        {
            for (int tries = 0; tries < 20; tries++)
            {
                try
                {
                    if (Directory.Exists(folder)) Directory.Delete(folder, true);
                    return true;
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
                Thread.Sleep(300);
            }
            return false;
        }

        private static void RemoveIfEmpty(string folder)
        {
            try { if (Directory.Exists(folder) && !Directory.EnumerateFileSystemEntries(folder).Any()) Directory.Delete(folder); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }

        private string Moved(string path, string folder)
        {
            return Inside(path, Folder) ? folder + path.Substring(Folder.Length) : path;
        }

        private void PointShortcutsTo(string folder)
        {
            string roaming = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string[] places =
            {
                Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                Path.Combine(roaming, @"Microsoft\Internet Explorer\Quick Launch")
            };
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            foreach (string file in places.Where(Directory.Exists).SelectMany(ShortcutsIn))
            {
                try
                {
                    dynamic shortcut = shell.CreateShortcut(file);
                    string target = shortcut.TargetPath;
                    if (string.IsNullOrEmpty(target) || !Inside(target, Folder)) continue;
                    shortcut.TargetPath = Moved(target, folder);
                    shortcut.WorkingDirectory = folder;
                    shortcut.IconLocation = Moved((string)shortcut.IconLocation, folder);
                    shortcut.Save();
                }
                catch (COMException) { }
                catch (UnauthorizedAccessException) { }
            }
        }

        private static IEnumerable<string> ShortcutsIn(string folder)
        {
            string[] files = new string[0], inside = new string[0];
            try
            {
                files = Directory.GetFiles(folder, "*.lnk");
                inside = Directory.GetDirectories(folder);
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            bool deeper = !folder.Equals(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), StringComparison.OrdinalIgnoreCase);
            return deeper ? files.Concat(inside.SelectMany(ShortcutsIn)) : files;
        }

        private void PointStartTo(string folder)
        {
            using (RegistryKey key = Registry.CurrentUser.OpenSubKey(StartKey, true))
            {
                if (key == null) return;
                foreach (string name in key.GetValueNames())
                {
                    string command = key.GetValue(name) as string;
                    if (command != null && command.StartsWith("\"" + Folder + "\\", StringComparison.OrdinalIgnoreCase))
                    {
                        key.SetValue(name, "\"" + folder + command.Substring(Folder.Length + 1));
                    }
                }
            }
        }

        private Process[] Running()
        {
            return Process.GetProcesses().Where(process =>
            {
                string name = process.ProcessName;
                if (name != "chrome" && name != "chrome_proxy" && name != "notification_helper" && !name.StartsWith("kite")) return false;
                try { return Inside(process.MainModule.FileName, Folder); }
                catch (Win32Exception) { return false; }
                catch (InvalidOperationException) { return false; }
            }).ToArray();
        }

        private Process[] Windows()
        {
            return Running().Where(process => process.MainWindowHandle != IntPtr.Zero).ToArray();
        }

        private void Close()
        {
            if (IsOpen) CloseCalmly();
            foreach (Process process in Running())
            {
                try
                {
                    process.Kill();
                    process.WaitForExit(5000);
                }
                catch (Win32Exception) { }
                catch (InvalidOperationException) { }
            }
        }

        private void CloseCalmly()
        {
            uint session;
            if (RmStartSession(out session, 0, Guid.NewGuid().ToString("N")) != 0) return;
            try
            {
                if (RmRegisterResources(session, 1, new[] { Program }, 0, IntPtr.Zero, 0, null) == 0) RmShutdown(session, CloseEvenIfStuck, IntPtr.Zero);
            }
            finally { RmEndSession(session); }
        }

        [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)]
        private static extern int RmStartSession(out uint session, int flags, string key);

        [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)]
        private static extern int RmRegisterResources(uint session, uint files, string[] names, uint applications, IntPtr processes, uint services, string[] serviceNames);

        [DllImport("rstrtmgr.dll")]
        private static extern int RmShutdown(uint session, uint flags, IntPtr status);

        [DllImport("rstrtmgr.dll")]
        private static extern int RmEndSession(uint session);
    }
}
