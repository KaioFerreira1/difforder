using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyTitle("difforder")]
[assembly: AssemblyProduct("difforder")]
[assembly: AssemblyDescription("difforder")]
[assembly: AssemblyCompany("difforder")]

namespace Difforder
{
    public sealed class Project
    {
        public string id { get; set; }
        public string name { get; set; }
        public long opened { get; set; }
    }

    public sealed class Library
    {
        public List<Project> projects { get; set; }
    }

    public sealed class Settings
    {
        public bool startup { get; set; }
        public string scanRoot { get; set; }
    }

    // The tray is a companion to this server PID. Closing the server (including
    // a CLI stop or upgrade) releases the icon and the executable automatically.
    sealed class Tray : ApplicationContext
    {
        readonly NotifyIcon icon;
        readonly ContextMenuStrip menu;
        readonly string url, node, app, version;
        readonly Process parent;
        readonly Control dispatcher = new Control();
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024 };
        bool busy;

        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            if (args.Length == 1 && args[0] == "--pick-folder")
            {
                try { FolderPicker.Choose(); }
                catch (Exception) { Environment.ExitCode = 1; }
                return;
            }
            if (args.Length != 4) return;
            // A rapid CLI stop can finish before the notification area is ready.
            try { using (var tray = new Tray(args)) Application.Run(tray); }
            catch (ArgumentException) { return; }
        }

        Tray(string[] args)
        {
            parent = Process.GetProcessById(int.Parse(args[0]));
            url = "http://127.0.0.1:" + UInt16.Parse(args[1]);
            version = args[2];
            node = args[3];
            app = Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar)).FullName;
            menu = new ContextMenuStrip();
            menu.Opening += (sender, e) => { Populate(); e.Cancel = false; };
            icon = new NotifyIcon {
                Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath),
                Text = "difforder " + version + "  ·  " + url,
                ContextMenuStrip = menu,
                Visible = true
            };
            icon.MouseClick += (sender, e) => { if (e.Button == MouseButtons.Left) Open(""); };
            dispatcher.CreateControl();
            parent.Exited += (sender, e) => dispatcher.BeginInvoke(new Action(ExitThread));
            parent.EnableRaisingEvents = true;
            Populate();
        }

        T Read<T>(string file) where T : class, new()
        {
            try { return json.Deserialize<T>(File.ReadAllText(file)) ?? new T(); }
            catch (IOException) { return new T(); }
            catch (UnauthorizedAccessException) { return new T(); }
            catch (ArgumentException) { return new T(); }
            catch (InvalidOperationException) { return new T(); }
        }

        void Open(string fragment)
        {
            try { Process.Start(new ProcessStartInfo(url + "/" + fragment) { UseShellExecute = true }); }
            catch (Exception e) { Alert(e.Message); }
        }

        ToolStripMenuItem Item(string title, Action action)
        {
            var item = new ToolStripMenuItem(title);
            item.Click += (sender, e) => action();
            return item;
        }

        void Populate()
        {
            var items = menu.Items.Cast<ToolStripItem>().ToArray();
            menu.Items.Clear();
            foreach (var old in items) old.Dispose();
            var settings = Read<Settings>(Path.Combine(app, "installation.json"));
            var library = Read<Library>(Path.Combine(Path.GetDirectoryName(app), "projects.json"));
            menu.Items.Add(new ToolStripMenuItem("difforder  v" + version + "    ·    Running") { Enabled = false });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(Item("Open difforder", () => Open("")));
            var recent = new ToolStripMenuItem("Recent projects");
            foreach (var p in (library.projects ?? new List<Project>()).Where(p => p != null)
                .OrderByDescending(p => p.opened).Take(8))
            {
                Guid id;
                if (!Guid.TryParse(p.id, out id) || String.IsNullOrEmpty(p.name)) continue;
                var fragment = "#project=" + id.ToString();
                recent.DropDownItems.Add(Item(p.name.Replace("&", "&&"), () => Open(fragment)));
            }
            if (recent.DropDownItems.Count > 0) recent.DropDownItems.Add(new ToolStripSeparator());
            recent.DropDownItems.Add(Item("Manage projects…", () => Open("#projects")));
            menu.Items.Add(recent);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(Item(busy ? "Working…" : "Check for updates…", () => Run("update --check")));
            var preferences = new ToolStripMenuItem("Settings");
            var startup = Item("Start at login", () => Run(settings.startup ? "startup off" : "startup on"));
            startup.Checked = settings.startup;
            preferences.DropDownItems.Add(Item("Open settings…", () => Open("#settings")));
            preferences.DropDownItems.Add(startup);
            preferences.DropDownItems.Add(Item("Manage projects…", () => Open("#projects")));
            preferences.DropDownItems.Add(Item("Copy local URL", () => Clipboard.SetText(url)));
            preferences.DropDownItems.Add(Item("Diagnostics…", () => Run("doctor")));
            menu.Items.Add(preferences);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(Item("Restart", () => Run("restart")));
            menu.Items.Add(Item("Quit difforder", () => Run("daemon stop")));
        }

        void Alert(string text)
        {
            MessageBox.Show(text, "difforder", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }

        async Task<string> Execute(string command)
        {
            var info = new ProcessStartInfo(node, "\"" + Path.Combine(app, "dist", "bin.js") + "\" " + command) {
                WorkingDirectory = Path.GetDirectoryName(app),
                UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardOutput = true, RedirectStandardError = true
            };
            // These commands deliberately outlive their parent server.
            if (command == "restart" || command == "daemon stop" || command == "update")
            {
                info.RedirectStandardOutput = info.RedirectStandardError = false;
                Process.Start(info).Dispose();
                return "";
            }
            using (var child = Process.Start(info))
            {
                var output = child.StandardOutput.ReadToEndAsync();
                var error = child.StandardError.ReadToEndAsync();
                await Task.WhenAll(output, error);
                await Task.Run(() => child.WaitForExit());
                if (child.ExitCode != 0) throw new Exception((await error).Trim() + "\n" + (await output).Trim());
                return (await output).Trim();
            }
        }

        async void Run(string command)
        {
            if (busy) return;
            busy = true;
            try
            {
                var result = await Execute(command);
                if (command == "update --check" && result.Contains("Run \"difforder update\""))
                {
                    if (MessageBox.Show(result.Split('\n')[1] + "\n\nInstall now and restart difforder?",
                        "difforder", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes)
                        await Execute("update");
                }
                else if (command == "doctor" || command == "update --check") Alert(result);
            }
            catch (Exception e) { Alert(e.Message); }
            finally { busy = false; }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                icon.Visible = false;
                icon.Dispose();
                menu.Dispose();
                dispatcher.Dispose();
                parent.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}
