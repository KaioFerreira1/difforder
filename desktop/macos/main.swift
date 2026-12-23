import AppKit

struct Project: Decodable {
    let id: String
    let name: String
    let opened: Double
}
struct Library: Decodable { let projects: [Project] }
struct Settings: Decodable { let startup: Bool }

final class MenuBar: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private let args = CommandLine.arguments
    private let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    private let folder = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent().deletingLastPathComponent()
    private var watcher: DispatchSourceProcess?
    private var running = false
    private var address: String { "http://127.0.0.1:" + args[2] + "/" }

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard args.count == 5, let pid = Int32(args[1]), pid == getppid(), UInt16(args[2]) != nil else {
            NSApp.terminate(nil)
            return
        }
        let source = DispatchSource.makeProcessSource(identifier: pid, eventMask: .exit, queue: .main)
        source.setEventHandler { NSApp.terminate(nil) }
        source.resume()
        watcher = source
        let mark = NSImage(size: NSSize(width: 18, height: 18), flipped: false) { _ in
            let path = NSBezierPath()
            path.lineWidth = 1.8
            path.lineCapStyle = .round
            for (y, target) in [(5.0, 13.0), (13.0, 5.0)] {
                path.move(to: NSPoint(x: 1, y: y))
                path.curve(to: NSPoint(x: 16, y: target),
                           controlPoint1: NSPoint(x: 11, y: y), controlPoint2: NSPoint(x: 7, y: target))
                path.move(to: NSPoint(x: 14, y: target - 2))
                path.line(to: NSPoint(x: 16, y: target))
                path.line(to: NSPoint(x: 14, y: target + 2))
            }
            NSColor.black.setStroke()
            path.stroke()
            return true
        }
        mark.isTemplate = true
        item.button?.image = mark
        item.button?.toolTip = "difforder"
        let menu = NSMenu()
        menu.delegate = self
        item.menu = menu
    }

    private func read<T: Decodable>(_ file: URL) -> T? {
        guard let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    private func command(_ title: String, _ action: String) -> NSMenuItem {
        let button = NSMenuItem(title: title, action: #selector(performCommand(_:)), keyEquivalent: "")
        button.representedObject = action
        button.target = self
        return button
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let settings: Settings? = read(folder.appendingPathComponent("installation.json"))
        let library: Library? = read(folder.deletingLastPathComponent().appendingPathComponent("projects.json"))
        menu.addItem(withTitle: "difforder  v" + args[3] + "  ·  Running", action: nil, keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(command("Open difforder", "#"))
        let recent = NSMenuItem(title: "Recent projects", action: nil, keyEquivalent: "")
        let projects = NSMenu()
        for p in (library?.projects ?? []).sorted(by: { $0.opened > $1.opened }).prefix(8) where UUID(uuidString: p.id) != nil {
            projects.addItem(command(p.name, "#project=" + p.id))
        }
        if projects.items.count > 0 { projects.addItem(.separator()) }
        projects.addItem(command("Manage projects…", "#projects"))
        recent.submenu = projects
        menu.addItem(recent)
        menu.addItem(.separator())
        menu.addItem(command(running ? "Working…" : "Check for updates…", "update --check"))
        let preferences = NSMenuItem(title: "Settings", action: nil, keyEquivalent: "")
        let options = NSMenu()
        let enabled = settings?.startup == true
        let toggle = command("Start at login", enabled ? "startup off" : "startup on")
        toggle.state = enabled ? .on : .off
        options.addItem(command("Open settings…", "#settings"))
        options.addItem(toggle)
        options.addItem(command("Manage projects…", "#projects"))
        options.addItem(command("Copy local URL", "copy"))
        options.addItem(command("Diagnostics…", "doctor"))
        preferences.submenu = options
        menu.addItem(preferences)
        menu.addItem(.separator())
        menu.addItem(command("Restart", "restart"))
        menu.addItem(command("Quit difforder", "daemon stop"))
    }

    @objc private func performCommand(_ item: NSMenuItem) {
        guard let action = item.representedObject as? String else { return }
        if action.hasPrefix("#"), let url = URL(string: address + action) {
            NSWorkspace.shared.open(url)
        } else if action == "copy" {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(address, forType: .string)
        } else if !running {
            run(action)
        }
    }

    private func run(_ action: String) {
        let task = Process()
        task.executableURL = URL(fileURLWithPath: args[4])
        task.arguments = [folder.appendingPathComponent("dist/bin.js").path] + action.components(separatedBy: " ")
        task.currentDirectoryURL = folder.deletingLastPathComponent()
        let output = Pipe()
        let showResult = ["doctor", "update --check", "startup off", "startup on"].contains(action)
        task.standardOutput = showResult ? output : FileHandle.nullDevice
        task.standardError = task.standardOutput
        task.terminationHandler = { task in
            guard showResult else { return }
            let data = output.fileHandleForReading.readDataToEndOfFile()
            let result = String(decoding: data, as: UTF8.self)
            DispatchQueue.main.async {
                self.running = false
                if action.hasPrefix("startup") && task.terminationStatus == 0 { return }
                let dialog = NSAlert()
                dialog.messageText = "difforder"
                dialog.informativeText = result
                if task.terminationStatus == 0 && result.contains("Run \"difforder update\"") {
                    dialog.addButton(withTitle: "Install and restart")
                    dialog.addButton(withTitle: "Cancel")
                    if dialog.runModal() == .alertFirstButtonReturn { self.run("update") }
                } else { dialog.runModal() }
            }
        }
        do { try task.run(); running = showResult }
        catch { NSAlert(error: error).runModal() }
    }
}

let app = NSApplication.shared
let delegate = MenuBar()
app.setActivationPolicy(.accessory)
app.delegate = delegate
app.run()
