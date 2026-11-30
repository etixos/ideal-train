import SwiftUI
import UniformTypeIdentifiers
import WebKit

// Diamond Stop Back Office, Mac prototype.
// The whole interface is prototype/back-office.html, shown in a web view. This file adds what only a Mac app can:
// a real window and menu bar, keyboard shortcuts, printing, and saving the entries to a file on this Mac.

@main
struct BackOfficeApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var model = WebModel()

    var body: some Scene {
        WindowGroup("Diamond Stop Back Office") {
            WebView(model: model)
                .frame(minWidth: 1024, minHeight: 680)
        }
        .defaultSize(width: 1440, height: 900)
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("New Entry") { model.run("window.app && app.primary()") }
                    .keyboardShortcut("n", modifiers: .command)
            }
            CommandGroup(replacing: .printItem) {
                Button("Print…") { model.printPage() }
                    .keyboardShortcut("p", modifiers: .command)
            }
            CommandGroup(after: .textEditing) {
                Button("Find") { model.run("window.app && app.find()") }
                    .keyboardShortcut("f", modifiers: .command)
            }
            CommandMenu("Data") {
                Toggle("Sample data", isOn: Binding(get: { model.mode == .sample }, set: { if $0 { model.setMode(.sample) } }))
                Toggle("Real data", isOn: Binding(get: { model.mode == .real }, set: { if $0 { model.setMode(.real) } }))
                Divider()
                Button("Discard my changes") { model.discardRealChanges() }
                    .disabled(model.mode != .real)
                Button("Reload real data from Reports…") { model.explainReload() }
            }
            CommandMenu("Go") {
                ForEach(0..<WebModel.sections.count, id: \.self) { index in
                    let section = WebModel.sections[index]
                    if index < 9 {
                        Button(section.title) { model.go(section.id) }
                            .keyboardShortcut(KeyEquivalent(Character(String(index + 1))), modifiers: .command)
                    } else {
                        Button(section.title) { model.go(section.id) }
                    }
                }
            }
        }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        // Lets the app come to the front when it is started with `swift run`, outside an app bundle.
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

/// Sample is the invented data set. Real is a copy of the store's figures made by tools/reports_to_backoffice.py.
enum DataMode: String {
    case sample, real
}

struct NavSection {
    let id: String
    let title: String
}

@MainActor
final class WebModel: NSObject, ObservableObject, WKScriptMessageHandler {
    static let sections: [NavSection] = [
        NavSection(id: "today", title: "Today"),
        NavSection(id: "review", title: "Review"),
        NavSection(id: "daily-reports", title: "Daily Reports"),
        NavSection(id: "transactions", title: "Transactions"),
        NavSection(id: "fuel", title: "Fuel"),
        NavSection(id: "lottery", title: "Lottery"),
        NavSection(id: "price-book", title: "Price Book"),
        NavSection(id: "receivables", title: "Receivables"),
        NavSection(id: "deposits", title: "Bank Deposits"),
        NavSection(id: "vendors", title: "Vendors"),
        NavSection(id: "invoices", title: "Invoices"),
        NavSection(id: "summary", title: "Sales Summary"),
        NavSection(id: "custom", title: "Custom Reports"),
        NavSection(id: "log", title: "Change Log")
    ]

    let webView: WKWebView
    private let content: WKUserContentController
    /// The invented data set and its edits.
    private let saveURL: URL
    /// The converter's output. The app only ever reads it.
    private let realURL: URL
    /// Edits made in Real mode, so the converted copy stays as it came from Reports.
    private let workingURL: URL
    @Published private(set) var mode: DataMode = .sample

    private var hasRealData: Bool { FileManager.default.fileExists(atPath: realURL.path) }

    override init() {
        let files = FileManager.default
        let support = files.urls(for: .applicationSupportDirectory, in: .userDomainMask).first ?? files.temporaryDirectory
        let folder = support.appendingPathComponent("DiamondStopBackOffice", isDirectory: true)
        try? files.createDirectory(at: folder, withIntermediateDirectories: true)
        saveURL = folder.appendingPathComponent("prototype-data.json")
        realURL = folder.appendingPathComponent("real-data.json")
        workingURL = folder.appendingPathComponent("real-working.json")

        content = WKUserContentController()
        let configuration = WKWebViewConfiguration()
        configuration.userContentController = content
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        if UserDefaults.standard.string(forKey: "dataMode") == DataMode.real.rawValue, hasRealData {
            mode = .real
        }

        content.add(self, name: "store")
        content.add(self, name: "storeReal")
        content.add(self, name: "export")
        installSavedData()
        loadPage()
    }

    /// Hands the saved entries to the page before it starts, so it opens where it was left.
    private func installSavedData() {
        content.removeAllUserScripts()
        var source = "window.__MAC__ = true;"
        let url = mode == .sample ? saveURL : (FileManager.default.fileExists(atPath: workingURL.path) ? workingURL : realURL)
        if let data = try? Data(contentsOf: url),
           (try? JSONSerialization.jsonObject(with: data)) != nil,
           let text = String(data: data, encoding: .utf8) {
            source += "window.__SAVED__ = " + text + ";"
        }
        content.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    private func webFolder() -> URL? {
        if let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web") {
            return page.deletingLastPathComponent()
        }
        // Started with `swift run`: use the folder scripts/build-app.sh prepares.
        let root = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        let folder = root.appendingPathComponent("build/Web", isDirectory: true)
        return FileManager.default.fileExists(atPath: folder.appendingPathComponent("index.html").path) ? folder : nil
    }

    private func loadPage() {
        if let folder = webFolder() {
            webView.loadFileURL(folder.appendingPathComponent("index.html"), allowingReadAccessTo: folder)
        } else {
            webView.loadHTMLString("<p style=\"font: 14px -apple-system; padding: 32px\">The interface files are missing. Run scripts/build-app.sh first.</p>", baseURL: nil)
        }
    }

    func setMode(_ newMode: DataMode) {
        guard newMode != mode else { return }
        if newMode == .real, !hasRealData {
            let alert = NSAlert()
            alert.messageText = "No real data yet"
            alert.informativeText = "Run the converter first. Data, Reload real data from Reports explains how."
            alert.runModal()
            return
        }
        mode = newMode
        UserDefaults.standard.set(newMode.rawValue, forKey: "dataMode")
        installSavedData()
        webView.reload()
    }

    /// Starts Real mode again from the converted copy.
    func discardRealChanges() {
        guard mode == .real else { return }
        let alert = NSAlert()
        alert.messageText = "Discard your changes to the real figures?"
        alert.informativeText = "Everything you entered in Real mode goes. The figures go back to the copy taken from Reports."
        alert.addButton(withTitle: "Discard")
        alert.addButton(withTitle: "Cancel")
        guard alert.runModal() == .alertFirstButtonReturn else { return }
        try? FileManager.default.removeItem(at: workingURL)
        installSavedData()
        webView.reload()
    }

    /// The app never reads Reports itself. This only says how to run the converter.
    func explainReload() {
        let command = "python3 tools/reports_to_backoffice.py"
        let alert = NSAlert()
        alert.messageText = "Reload real data from Reports"
        alert.informativeText = "This app never reads Reports. In Terminal, in the ideal-train folder, run:\n\n\(command)\n\nIt copies Reports' files to a temporary folder, reads the copies, writes a new real-data.json and deletes the copies. Then choose Data, Discard my changes to start from the new copy."
        alert.addButton(withTitle: "Copy Command")
        alert.addButton(withTitle: "OK")
        if alert.runModal() == .alertFirstButtonReturn {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(command, forType: .string)
        }
    }

    func run(_ script: String) {
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    func go(_ id: String) {
        run("window.app && app.go('\(id)')")
    }

    func printPage() {
        guard let window = webView.window else { return }
        let info = NSPrintInfo.shared
        info.horizontalPagination = .fit
        info.topMargin = 36
        info.bottomMargin = 36
        info.leftMargin = 36
        info.rightMargin = 36
        let operation = webView.printOperation(with: info)
        operation.view?.frame = webView.bounds
        operation.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }

    /// Asks where to save the exported report, then writes the CSV text or prints the current screen to a PDF there.
    private func exportFile(name: String, format: String, csv: String) {
        guard let window = webView.window else { return }
        let pdf = format == "pdf"
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name + (pdf ? ".pdf" : ".csv")
        panel.allowedContentTypes = [pdf ? .pdf : .commaSeparatedText]
        panel.canCreateDirectories = true
        panel.beginSheetModal(for: window) { [weak self] response in
            guard let self, response == .OK, let url = panel.url else { return }
            if pdf {
                self.savePDF(to: url, window: window)
            } else {
                do {
                    try Data(csv.utf8).write(to: url, options: .atomic)
                    self.exported(true, url)
                } catch {
                    self.exported(false, url)
                }
            }
        }
    }

    private var exportURL: URL?

    private func savePDF(to url: URL, window: NSWindow) {
        guard let info = NSPrintInfo.shared.copy() as? NSPrintInfo else { return }
        info.horizontalPagination = .fit
        info.topMargin = 36
        info.bottomMargin = 36
        info.leftMargin = 36
        info.rightMargin = 36
        info.jobDisposition = .save
        info.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = url
        let operation = webView.printOperation(with: info)
        operation.showsPrintPanel = false
        operation.showsProgressPanel = false
        operation.view?.frame = webView.bounds
        exportURL = url
        operation.runModal(for: window, delegate: self, didRun: #selector(pdfDone(_:success:contextInfo:)), contextInfo: nil)
    }

    @objc private func pdfDone(_ operation: NSPrintOperation, success: Bool, contextInfo: UnsafeMutableRawPointer?) {
        guard let url = exportURL else { return }
        exportURL = nil
        exported(success && FileManager.default.fileExists(atPath: url.path), url)
    }

    private func exported(_ ok: Bool, _ url: URL) {
        let name = (try? JSONSerialization.data(withJSONObject: [url.lastPathComponent])).flatMap { String(data: $0, encoding: .utf8) } ?? "[\"\"]"
        run("window.app && app.exported(\(ok), \(name)[0])")
    }

    // The page sends its whole data set as JSON after each change, or "reset" to start over.
    // "export" carries a report to save: {name, format: "csv" or "pdf", csv}.
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "export", let body = message.body as? String,
           let object = try? JSONSerialization.jsonObject(with: Data(body.utf8)) as? [String: Any] {
            exportFile(name: object["name"] as? String ?? "Report", format: object["format"] as? String ?? "csv", csv: object["csv"] as? String ?? "")
            return
        }
        guard let body = message.body as? String else { return }
        // Real mode saves to the working copy only. Sample mode saves to the sample file only. "Reset" only ever touches the sample file.
        if message.name == "storeReal" {
            guard mode == .real, body != "reset" else { return }
            try? Data(body.utf8).write(to: workingURL, options: .atomic)
            return
        }
        guard message.name == "store" else { return }
        if body == "reset" {
            try? FileManager.default.removeItem(at: saveURL)
            if mode == .sample {
                installSavedData()
                webView.reload()
            }
        } else if mode == .sample {
            try? Data(body.utf8).write(to: saveURL, options: .atomic)
        }
    }
}

struct WebView: NSViewRepresentable {
    let model: WebModel

    func makeNSView(context: Context) -> WKWebView { model.webView }
    func updateNSView(_ nsView: WKWebView, context: Context) {}
}
