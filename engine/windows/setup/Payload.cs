using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;

namespace KiteSetup
{
    internal sealed class Outcome
    {
        internal bool Worked;
        internal bool Replaced;
        internal int Code;
        internal string Reason = "";

        internal bool IsFinal { get { return Code == 4 || Code == 6 || Code == 9; } }
    }

    internal sealed class Payload
    {
        private const string Mark = "KITESET1";
        private const int HashLength = 32;
        private const int TrailerLength = HashLength + 8 + 8;
        private const int Incomplete = 1;

        private static readonly Dictionary<int, string> Reasons = new Dictionary<int, string>
        {
            { 4, "A newer version of Kite is already on this computer, so nothing was changed." },
            { 6, "Kite is already installed for everyone on this computer. Update it from Kite itself." },
            { 9, "Kite needs Windows 10 or newer." },
            { 12, "Kite could not be unpacked. Check that this computer has enough free space, then try again." },
            { 14, "Windows didn’t allow the installation." },
            { 112, "Kite could not be unpacked. Check that this computer has enough free space, then try again." }
        };

        private readonly string file;
        private readonly long start, length;
        private readonly byte[] hash;

        internal Payload(string file)
        {
            this.file = file;
            using (FileStream self = File.OpenRead(file))
            {
                if (self.Length < TrailerLength) return;
                self.Seek(-TrailerLength, SeekOrigin.End);
                byte[] trailer = new byte[TrailerLength];
                if (self.Read(trailer, 0, trailer.Length) != trailer.Length) return;
                if (Encoding.ASCII.GetString(trailer, HashLength + 8, 8) != Mark) return;
                long size = BitConverter.ToInt64(trailer, HashLength);
                if (size <= 0 || size > self.Length - TrailerLength) return;
                hash = trailer.Take(HashLength).ToArray();
                length = size;
                start = self.Length - TrailerLength - size;
            }
        }

        internal bool IsWhole { get { return length > 0; } }

        private static Outcome Failed(int code, string reason) { return new Outcome { Code = code, Reason = reason }; }

        internal Outcome Install(string arguments, Action<double> report)
        {
            const string damaged = "This download is incomplete. Get Kite again from getkite.pages.dev, then try once more.";
            if (!IsWhole) return Failed(Incomplete, damaged);
            string folder = Path.Combine(Path.GetTempPath(), "KiteSetup-" + Guid.NewGuid().ToString("N"));
            try
            {
                Directory.CreateDirectory(folder);
                string installer = Path.Combine(folder, "kite-installer.exe");
                if (!Unpack(installer, report)) return Failed(Incomplete, damaged);
                report(1);
                return Run(installer, folder, arguments);
            }
            catch (IOException problem)
            {
                bool full = (problem.HResult & 0xFFFF) == 112;
                return Failed(full ? 112 : Incomplete, full ? Reasons[112] : problem.Message);
            }
            catch (UnauthorizedAccessException problem) { return Failed(Incomplete, problem.Message); }
            catch (Win32Exception problem) { return Failed(problem.NativeErrorCode, problem.Message); }
            finally { Remove(folder); }
        }

        private bool Unpack(string target, Action<double> report)
        {
            byte[] buffer = new byte[1 << 20];
            using (SHA256 check = SHA256.Create())
            using (FileStream from = File.OpenRead(file))
            using (FileStream to = new FileStream(target, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                from.Seek(start, SeekOrigin.Begin);
                for (long left = length; left > 0;)
                {
                    int read = from.Read(buffer, 0, (int)Math.Min(buffer.Length, left));
                    if (read == 0) return false;
                    check.TransformBlock(buffer, 0, read, null, 0);
                    to.Write(buffer, 0, read);
                    left -= read;
                    report(Math.Min(0.999, 1 - (double)left / length));
                }
                check.TransformFinalBlock(buffer, 0, 0);
                return check.Hash.SequenceEqual(hash);
            }
        }

        private static Outcome Run(string installer, string folder, string arguments)
        {
            string options = arguments.Length == 0 ? "--do-not-launch-chrome" : arguments;
            ProcessStartInfo how = new ProcessStartInfo(installer, options) { UseShellExecute = false, WorkingDirectory = folder };
            using (Process process = Process.Start(how))
            {
                process.WaitForExit();
                int code = process.ExitCode;
                string reason;
                if (code == 0) return new Outcome { Worked = true };
                return Failed(code, Reasons.TryGetValue(code, out reason) ? reason : "Kite could not be installed. Close other Kite windows and try again.");
            }
        }

        private static void Remove(string folder)
        {
            try { if (Directory.Exists(folder)) Directory.Delete(folder, true); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }
}
