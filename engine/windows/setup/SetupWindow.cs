using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using Microsoft.Win32;

namespace KiteSetup
{
    internal sealed class SetupWindow
    {
        private const double BarWidth = 398;
        private const double WaitingWidth = 130;
        private const string BringTabsBack = "--restore-last-session --hide-crash-restore-bubble";

        private readonly Window window;
        private readonly Payload payload;
        private readonly TextBlock heading, words, note;
        private readonly FrameworkElement progress, choices, more;
        private readonly Border bar;
        private readonly Button go, back, dismiss;
        private readonly CheckBox erase;
        private readonly bool calm = !SystemParameters.ClientAreaAnimation;
        private Action onGo, onBack;
        private bool working, wasOpen;

        internal SetupWindow(Payload payload)
        {
            this.payload = payload;
            using (Stream markup = Application.GetResourceStream(new Uri("setupwindow.xaml", UriKind.Relative)).Stream)
            {
                window = (Window)XamlReader.Load(markup);
            }
            heading = Find<TextBlock>("Heading");
            words = Find<TextBlock>("Words");
            note = Find<TextBlock>("Note");
            progress = Find<FrameworkElement>("Progress");
            bar = Find<Border>("Bar");
            go = Find<Button>("Go");
            back = Find<Button>("Back");
            choices = Find<FrameworkElement>("Choices");
            more = Find<FrameworkElement>("More");
            erase = Find<CheckBox>("Erase");
            dismiss = Find<Button>("Dismiss");
            window.Title = Product.Name + " Setup";
            window.Resources["Display"] = new FontFamily(new Uri("pack://application:,,,/KiteSetup;component/"), "./fonts/#Instrument Serif");
            Paint(PrefersDark());
            AutomationProperties.SetLiveSetting(words, AutomationLiveSetting.Polite);
            go.Click += delegate { onGo(); };
            back.Click += delegate { onBack(); };
            Find<Button>("Repair").Click += delegate { Repair(); };
            Find<Button>("Move").Click += delegate { ChooseFolder(); };
            Find<Button>("Uninstall").Click += delegate { AskToUninstall(); };
            dismiss.Click += delegate { window.Close(); };
            Find<Button>("Minimise").Click += delegate { window.WindowState = WindowState.Minimized; };
            Find<Border>("Handle").MouseLeftButtonDown += delegate(object sender, MouseButtonEventArgs press)
            {
                if (press.ButtonState == MouseButtonState.Pressed) window.DragMove();
            };
            window.Closing += delegate(object sender, System.ComponentModel.CancelEventArgs closing) { closing.Cancel = working; };
            window.Loaded += delegate { Fly(); go.Focus(); };
            ShowStart();
        }

        internal Window Window { get { return window; } }

        private T Find<T>(string name) where T : class { return (T)window.FindName(name); }

        private static bool PrefersDark()
        {
            object light = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1);
            return light is int && (int)light == 0;
        }

        private void Set(string name, string color)
        {
            window.Resources[name] = new SolidColorBrush((Color)ColorConverter.ConvertFromString(color));
        }

        private void SetSky(params string[] colors)
        {
            LinearGradientBrush sky = new LinearGradientBrush { StartPoint = new Point(0.35, 0), EndPoint = new Point(0.65, 1) };
            for (int i = 0; i < colors.Length; i++)
            {
                sky.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString(colors[i]), (double)i / (colors.Length - 1)));
            }
            window.Resources["Sky"] = sky;
        }

        private void Paint(bool dark)
        {
            if (SystemParameters.HighContrast)
            {
                foreach (string name in new[] { "Base", "Sky", "OnAccent", "Glass" }) window.Resources[name] = SystemColors.WindowBrush;
                foreach (string name in new[] { "Text", "Muted", "Edge", "Line", "Track" }) window.Resources[name] = SystemColors.WindowTextBrush;
                foreach (string name in new[] { "Accent", "AccentFill", "Hover" }) window.Resources[name] = SystemColors.HighlightBrush;
                window.Resources["OnAccent"] = SystemColors.HighlightTextBrush;
                Find<Canvas>("Scene").Visibility = Visibility.Collapsed;
                return;
            }
            Find<Canvas>("Stars").Opacity = dark ? 1 : 0;
            Set("Base", dark ? "#141B3D" : "#FBFDFF");
            Set("Text", dark ? "#F5F7FF" : "#0E1A33");
            Set("Muted", dark ? "#C9CEE6" : "#3F4A66");
            Set("Edge", dark ? "#40F5F7FF" : "#B0FFFFFF");
            Set("Line", dark ? "#80F5F7FF" : "#700E1A33");
            Set("Track", dark ? "#38F5F7FF" : "#240E1A33");
            Set("Glass", dark ? "#1CF5F7FF" : "#8CFFFFFF");
            Set("Hover", dark ? "#28F5F7FF" : "#180E1A33");
            Set("Cloud", dark ? "#26F5F7FF" : "#E6FFFFFF");
            Set("Accent", dark ? "#6FB1FF" : "#2F6BFF");
            Set("AccentFill", dark ? "#6FB1FF" : "#2459E0");
            Set("OnAccent", dark ? "#070B1C" : "#FFFFFF");
            if (dark) SetSky("#070B1C", "#141B3D", "#2C2A5E", "#4B3B72");
            else SetSky("#BFDDFF", "#DCECFF", "#FBFDFF", "#FFE3EC");
        }

        private static DoubleAnimation Sway(double from, double to, double seconds)
        {
            return new DoubleAnimation(from, to, TimeSpan.FromSeconds(seconds))
            {
                AutoReverse = true,
                RepeatBehavior = RepeatBehavior.Forever,
                EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut }
            };
        }

        private void Fly()
        {
            if (calm) return;
            TransformGroup kite = (TransformGroup)Find<Canvas>("Kite").RenderTransform;
            kite.Children[0].BeginAnimation(RotateTransform.AngleProperty, Sway(4, 12, 4.2));
            kite.Children[1].BeginAnimation(TranslateTransform.YProperty, Sway(-5, 8, 3.4));
            Find<System.Windows.Shapes.Path>("CloudNear").RenderTransform.BeginAnimation(TranslateTransform.XProperty, Sway(-18, 26, 14));
            Find<System.Windows.Shapes.Path>("CloudFar").RenderTransform.BeginAnimation(TranslateTransform.XProperty, Sway(16, -22, 19));
        }

        private void Show(string title, string text, string small, string button, Action action)
        {
            heading.Text = title;
            words.Text = text;
            note.Text = small;
            note.Visibility = small.Length == 0 ? Visibility.Collapsed : Visibility.Visible;
            go.Content = button;
            choices.Visibility = button.Length == 0 ? Visibility.Collapsed : Visibility.Visible;
            back.Visibility = more.Visibility = erase.Visibility = Visibility.Collapsed;
            onGo = action;
            working = button.Length == 0;
            dismiss.IsEnabled = !working;
            dismiss.Opacity = working ? 0.35 : 1;
            progress.Visibility = working ? Visibility.Visible : Visibility.Collapsed;
            AutomationPeer peer = UIElementAutomationPeer.FromElement(words);
            if (peer != null) peer.RaiseAutomationEvent(AutomationEvents.LiveRegionChanged);
            if (!calm)
            {
                words.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(320)));
                heading.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(320)));
            }
            if (!working && window.IsLoaded) go.Focus();
        }

        private void Offer(string button, Action action)
        {
            back.Content = button;
            back.Visibility = Visibility.Visible;
            onBack = action;
        }

        private void ShowStart()
        {
            Installed kite = Installed.Find();
            string version = "Version " + Product.Version + " by Vane Labs";
            if (kite == null)
            {
                Show(Product.Name, "A calm browser that keeps what you do to yourself.", "Only for you on this computer, no administrator needed.\n" + version, "Install", Install);
                return;
            }
            Show(Product.Name, "Kite is already on this computer. Your tabs, bookmarks and settings stay as they are.", "Installed in " + kite.Home + "\n" + version, "Update", Update);
            more.Visibility = Visibility.Visible;
        }

        private void Install()
        {
            Run("Installing", "Unpacking Kite…", "Nothing about you or this computer is sent anywhere.", report => payload.Install("", report), Ready, Install);
        }

        private void Change(string title, string text, Func<Installed, Action<double>, Outcome> work, Action<Outcome> done, Action again)
        {
            Installed kite = Installed.Find();
            if (kite == null)
            {
                ShowStart();
                return;
            }
            wasOpen = wasOpen || kite.IsOpen;
            Run(title, text, wasOpen ? "Kite closed for a moment. Your tabs come back when it opens." : "Your tabs, bookmarks and settings stay as they are.", report => work(kite, report), done, again);
        }

        private void Update()
        {
            Change("Updating", "Unpacking Kite…", (kite, report) => kite.Update(payload, report), Ready, Update);
        }

        private void Repair()
        {
            Change("Repairing", "Unpacking fresh files…", (kite, report) => kite.Repair(payload, report), Ready, Repair);
        }

        private void ChooseFolder()
        {
            Installed kite = Installed.Find();
            string picked = FolderPicker.Ask(new WindowInteropHelper(window).Handle, "Where should Kite live?", "Choose this folder");
            if (picked == null || kite == null) return;
            string home = Installed.HomeIn(picked);
            string problem = kite.ProblemWith(home);
            if (problem != null) Show("Change location", problem, "", "Choose another", ChooseFolder);
            else Show("Change location", "Kite moves to " + home, "Kite closes for a moment. Your tabs, bookmarks and settings stay as they are.", "Move Kite", delegate { Move(home); });
            Offer("Back", ShowStart);
        }

        private void Move(string home)
        {
            Change("Moving", "Unpacking Kite in its new place…", (kite, report) => kite.MoveTo(home, payload, report), Ready, delegate { Move(home); });
        }

        private void AskToUninstall()
        {
            Show("Uninstall?", Product.Name + " and its shortcuts leave this computer.", "", "Uninstall", Uninstall);
            erase.IsChecked = false;
            erase.Visibility = Visibility.Visible;
            Offer("Keep Kite", ShowStart);
        }

        private void Uninstall()
        {
            bool all = erase.IsChecked == true;
            Change("Uninstalling", "Taking everything down…", (kite, report) => { report(1); return kite.Uninstall(all); }, delegate
            {
                Show("Goodbye", Product.Name + " is gone from this computer.", all ? "Your bookmarks, passwords and history were deleted too." : "Your bookmarks, passwords and history are kept, in case you come back.", "Close", window.Close);
            }, Uninstall);
        }

        private void Run(string title, string text, string small, Func<Action<double>, Outcome> work, Action<Outcome> done, Action again)
        {
            Show(title, text, small, "", null);
            bar.RenderTransform.BeginAnimation(TranslateTransform.XProperty, null);
            bar.Width = 0;
            Thread worker = new Thread(delegate()
            {
                Outcome outcome = work(share => window.Dispatcher.BeginInvoke(new Action(delegate { ShowShare(share); })));
                window.Dispatcher.BeginInvoke(new Action(delegate
                {
                    if (outcome.Worked) done(outcome);
                    else Explain(outcome, again);
                }));
            }) { IsBackground = true };
            worker.SetApartmentState(ApartmentState.STA);
            worker.Start();
        }

        private void ShowShare(double share)
        {
            if (share < 1)
            {
                bar.Width = Math.Max(8, BarWidth * share);
                return;
            }
            words.Text = "Putting everything in its place…";
            if (calm)
            {
                bar.Width = BarWidth;
                return;
            }
            bar.Width = WaitingWidth;
            bar.RenderTransform.BeginAnimation(TranslateTransform.XProperty, Sway(0, BarWidth - WaitingWidth, 1.3));
        }

        private void Ready(Outcome outcome)
        {
            Installed kite = Installed.Find();
            Show("All set", Product.Name + " is ready. Enjoy the quiet.", outcome.Reason, kite == null ? "Close" : "Open Kite", delegate
            {
                if (kite != null) Process.Start(new ProcessStartInfo(kite.Program, wasOpen ? BringTabsBack : "") { UseShellExecute = false, WorkingDirectory = kite.Folder });
                window.Close();
            });
        }

        private void Explain(Outcome outcome, Action again)
        {
            bool canRetry = payload.IsWhole && !outcome.IsFinal;
            Show("Not this time", outcome.Reason, "Code " + outcome.Code, canRetry ? "Try again" : "Close", canRetry ? again : window.Close);
            if (Installed.Find() != null) Offer("Back", ShowStart);
        }
    }
}
