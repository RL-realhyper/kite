using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Windows;

namespace KiteSetup
{
    internal static class Product
    {
        internal static readonly string Name = Read<AssemblyProductAttribute>().Product;
        internal static readonly string Version = Read<AssemblyInformationalVersionAttribute>().InformationalVersion;

        private static T Read<T>() where T : Attribute
        {
            return (T)Attribute.GetCustomAttribute(Assembly.GetExecutingAssembly(), typeof(T));
        }
    }

    internal static class Program
    {
        private const string MoveOption = "--move-to=";
        private const string QuietOption = "--do-not-launch-chrome";

        private const string WaitingHelper = "kite-update";
        private const string Plan = "plan.json";
        private const string OpenAgain = "relaunch";

        private static readonly string Here = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);

        private static void FreeVersionFolder()
        {
            Directory.SetCurrentDirectory(Path.GetTempPath());
            if (!File.Exists(Path.Combine(Here, Plan))) return;
            foreach (Process helper in Process.GetProcessesByName(WaitingHelper))
            {
                try
                {
                    if (!Path.GetDirectoryName(helper.MainModule.FileName).Equals(Here, StringComparison.OrdinalIgnoreCase)) continue;
                    helper.Kill();
                    helper.WaitForExit(5000);
                }
                catch (Win32Exception) { }
                catch (InvalidOperationException) { }
            }
        }

        private static bool HasNewerPlan()
        {
            string own = Path.Combine(Here, Plan);
            if (!File.Exists(own)) return false;
            DateTime made = File.GetLastWriteTimeUtc(own);
            return Directory.GetDirectories(Path.GetDirectoryName(Here))
                .Select(folder => Path.Combine(folder, Plan))
                .Any(plan => File.Exists(plan) && File.GetLastWriteTimeUtc(plan) > made);
        }

        private static Outcome UpdateQuietly(Installed kite, string arguments, Payload payload)
        {
            FreeVersionFolder();
            if (!File.Exists(Path.Combine(Here, Plan))) return kite.UpdateNow(arguments, payload);
            Outcome outcome = kite.UpdateWhenClosed(arguments, payload, HasNewerPlan);
            if (File.Exists(Path.Combine(Here, OpenAgain)) && !kite.WasReopened && !kite.IsRunning)
            {
                Process.Start(new ProcessStartInfo(kite.Program, "--restore-last-session") { UseShellExecute = false, WorkingDirectory = kite.Folder });
            }
            return outcome;
        }

        private static string ArgumentsAsTyped()
        {
            string line = Environment.CommandLine.TrimStart();
            int end = line.StartsWith("\"") ? line.IndexOf('"', 1) + 1 : line.IndexOf(' ');
            return end <= 0 ? "" : line.Substring(end).Trim();
        }

        [STAThread]
        private static int Main()
        {
            Payload payload = new Payload(Assembly.GetExecutingAssembly().Location);
            string arguments = ArgumentsAsTyped();
            if (arguments.Length > 0)
            {
                string place = Environment.GetCommandLineArgs().FirstOrDefault(argument => argument.StartsWith(MoveOption));
                Installed kite = place != null || arguments.Contains(QuietOption) ? Installed.Find() : null;
                Outcome outcome = kite == null
                    ? payload.Install(arguments, delegate { })
                    : place == null
                        ? UpdateQuietly(kite, arguments, payload)
                        : kite.MoveTo(Installed.HomeIn(place.Substring(MoveOption.Length)), payload, delegate { });
                return outcome.Worked ? 0 : outcome.Code;
            }
            bool first;
            using (new Mutex(true, "Local\\KiteSetup-" + Product.Name, out first))
            {
                if (!first) return 0;
                Application app = new Application();
                app.Run(new SetupWindow(payload).Window);
            }
            return 0;
        }
    }
}
