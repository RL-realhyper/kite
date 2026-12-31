using System;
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
                        ? kite.UpdateWhenClosed(arguments, payload)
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
