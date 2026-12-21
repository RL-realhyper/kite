using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Controls;
using System.Windows.Input;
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

        private readonly Window window;
        private readonly Payload payload;
        private readonly TextBlock heading, words, note;
        private readonly FrameworkElement progress;
        private readonly Border bar;
        private readonly Button go, dismiss;
        private readonly bool calm = !SystemParameters.ClientAreaAnimation;
        private Action onGo;
        private bool working;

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
            dismiss = Find<Button>("Dismiss");
            window.Title = Product.Name + " Setup";
            window.Resources["Display"] = new FontFamily(new Uri("pack://application:,,,/KiteSetup;component/"), "./fonts/#Instrument Serif");
            Paint(PrefersDark());
            AutomationProperties.SetLiveSetting(words, AutomationLiveSetting.Polite);
            go.Click += delegate { onGo(); };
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
                foreach (string name in new[] { "Base", "Sky", "OnAccent" }) window.Resources[name] = SystemColors.WindowBrush;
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
            go.Visibility = button.Length == 0 ? Visibility.Collapsed : Visibility.Visible;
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

        private void ShowStart()
        {
            bool update = Product.InstalledProgram() != null;
            Show(Product.Name,
                 "A calm browser that keeps what you do to yourself.",
                 (update ? "Your tabs, bookmarks and settings stay as they are.\n" : "Only for you on this computer, no administrator needed.\n") + "Version " + Product.Version + " by Vane Labs",
                 update ? "Update" : "Install",
                 Start);
        }

        private void Start()
        {
            Show(Product.InstalledProgram() != null ? "Updating" : "Installing", "Unpacking Kite…", "Nothing about you or this computer is sent anywhere.", "", null);
            bar.RenderTransform.BeginAnimation(TranslateTransform.XProperty, null);
            bar.Width = 0;
            Thread worker = new Thread(Work) { IsBackground = true };
            worker.Start();
        }

        private void Work()
        {
            Outcome outcome = payload.Install("", delegate(double share)
            {
                window.Dispatcher.BeginInvoke(new Action(delegate { ShowShare(share); }));
            });
            window.Dispatcher.BeginInvoke(new Action(delegate { Finish(outcome); }));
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

        private void Finish(Outcome outcome)
        {
            if (outcome.Worked)
            {
                string program = Product.InstalledProgram();
                Show("All set", Product.Name + " is ready. Enjoy the quiet.", "", program == null ? "Close" : "Open Kite", delegate
                {
                    if (program != null) Process.Start(new ProcessStartInfo(program) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(program) });
                    window.Close();
                });
                return;
            }
            bool again = payload.IsWhole && !outcome.IsFinal;
            Show("Not this time", outcome.Reason, "Code " + outcome.Code, again ? "Try again" : "Close", again ? (Action)Start : window.Close);
        }
    }
}
