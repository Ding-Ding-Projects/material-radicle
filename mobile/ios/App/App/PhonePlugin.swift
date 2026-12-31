import Capacitor
import Foundation
import LocalAuthentication
import Security
import UIKit

/// What the page cannot do by itself: files in the app's own folder, the keychain with Face ID or
/// Touch ID, requests to a host, and saving a file where the person chooses.
@objc(PhonePlugin)
public class PhonePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PhonePlugin"
    public let jsName = "Phone"
    public let pluginMethods: [CAPPluginMethod] = [
        "storeList", "storeRead", "storeCreate", "storeAppend", "storeClose", "storeAbort", "storeRename", "storeRemove", "storeFree",
        "keySave", "keyState", "keyLoad", "keyRemove", "keyReset", "biometrics", "http",
        "saveStart", "saveAppend", "saveEnd", "saveFrom", "info", "cover", "leave"
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    struct Refused: LocalizedError { let errorDescription: String? }

    // One queue, so steps of Storage happen in the order the page asked for them.
    private let disk = DispatchQueue(label: "phone.disk", qos: .userInitiated)
    private var writers: [String: FileHandle] = [:]
    private var saves: [String: (url: URL, handle: FileHandle)] = [:]
    private var saveCall: CAPPluginCall?
    private var shield: UIView?
    private var covered = false

    override public func load() {
        let centre = NotificationCenter.default
        centre.addObserver(self, selector: #selector(away), name: UIApplication.willResignActiveNotification, object: nil)
        centre.addObserver(self, selector: #selector(gone), name: UIApplication.didEnterBackgroundNotification, object: nil)
        centre.addObserver(self, selector: #selector(back), name: UIApplication.didBecomeActiveNotification, object: nil)
        // Files on their way to "Save to Files" are plain. None outlives a restart of the app.
        try? FileManager.default.removeItem(at: outbox)
    }

    private func answer(_ call: CAPPluginCall, on queue: DispatchQueue? = nil, _ work: @escaping () throws -> [String: Any]) {
        (queue ?? disk).async {
            do { call.resolve(try work()) } catch { call.reject(error.localizedDescription) }
        }
    }

    private func bytes(_ call: CAPPluginCall, _ key: String) throws -> Data {
        guard let data = Data(base64Encoded: call.getString(key) ?? "") else { throw Refused(errorDescription: "The data did not arrive whole.") }
        return data
    }

    // MARK: Files of Storage

    /// Encrypted files belong in the phone's own backup, so the folder is not left out of it.
    private func root() throws -> URL {
        let dir = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("storage", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
        return dir
    }

    private func file(_ call: CAPPluginCall, _ key: String = "name") throws -> URL {
        let name = call.getString(key) ?? ""
        guard name.range(of: "^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$", options: .regularExpression) != nil else { throw Refused(errorDescription: "That file name is not allowed.") }
        return try root().appendingPathComponent(name, isDirectory: false)
    }

    /// F_FULLFSYNC waits until the bytes are on the flash itself; fsync alone does not on Apple systems.
    private func settle(_ fd: Int32) throws {
        if fcntl(fd, F_FULLFSYNC) == -1, fsync(fd) == -1 { throw Refused(errorDescription: "The file could not be written to the phone.") }
    }
    private func settleFolder() {
        guard let path = try? root().path else { return }
        let fd = open(path, O_RDONLY)
        if fd >= 0 { _ = fsync(fd); close(fd) }
    }

    @objc func storeList(_ call: CAPPluginCall) {
        answer(call) {
            let all = try FileManager.default.contentsOfDirectory(at: self.root(), includingPropertiesForKeys: [.fileSizeKey])
            return ["files": try all.map { ["name": $0.lastPathComponent, "size": try $0.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0] as [String: Any] }]
        }
    }

    @objc func storeRead(_ call: CAPPluginCall) {
        answer(call) {
            guard let offset = call.getDouble("offset"), let length = call.getInt("length"), offset >= 0, length >= 0, length <= 16 << 20 else { throw Refused(errorDescription: "That part of a file cannot be read.") }
            let h = try FileHandle(forReadingFrom: self.file(call))
            defer { try? h.close() }
            try h.seek(toOffset: UInt64(offset))
            return ["data": (length == 0 ? Data() : try h.read(upToCount: length) ?? Data()).base64EncodedString()]
        }
    }

    @objc func storeCreate(_ call: CAPPluginCall) {
        answer(call) {
            let url = try self.file(call)
            try? self.writers.removeValue(forKey: url.lastPathComponent)?.close()
            guard FileManager.default.createFile(atPath: url.path, contents: nil, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]) else { throw Refused(errorDescription: "The file could not be made.") }
            self.writers[url.lastPathComponent] = try FileHandle(forWritingTo: url)
            return [:]
        }
    }

    @objc func storeAppend(_ call: CAPPluginCall) {
        answer(call) {
            guard let h = self.writers[call.getString("name") ?? ""] else { throw Refused(errorDescription: "That file is not being written.") }
            try h.write(contentsOf: self.bytes(call, "data"))
            return [:]
        }
    }

    @objc func storeClose(_ call: CAPPluginCall) {
        answer(call) {
            guard let h = self.writers.removeValue(forKey: call.getString("name") ?? "") else { throw Refused(errorDescription: "That file is not being written.") }
            defer { try? h.close() }
            try self.settle(h.fileDescriptor)
            return [:]
        }
    }

    @objc func storeAbort(_ call: CAPPluginCall) {
        answer(call) {
            try? self.writers.removeValue(forKey: call.getString("name") ?? "")?.close()
            try? FileManager.default.removeItem(at: self.file(call))
            return [:]
        }
    }

    @objc func storeRename(_ call: CAPPluginCall) {
        answer(call) {
            // rename() replaces in one step; FileManager.moveItem refuses when the name is taken.
            guard rename(try self.file(call, "from").path, try self.file(call, "to").path) == 0 else { throw Refused(errorDescription: String(cString: strerror(errno))) }
            self.settleFolder()
            return [:]
        }
    }

    @objc func storeRemove(_ call: CAPPluginCall) {
        answer(call) {
            let path = try self.file(call).path
            if unlink(path) != 0, errno != ENOENT { throw Refused(errorDescription: String(cString: strerror(errno))) }
            self.settleFolder()
            return [:]
        }
    }

    @objc func storeFree(_ call: CAPPluginCall) {
        answer(call) { ["free": Double(try self.root().resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]).volumeAvailableCapacityForImportantUsage ?? 0)] }
    }

    // MARK: The keychain

    private func query(_ call: CAPPluginCall) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "phone-keys", kSecAttrAccount as String: call.getString("name") ?? ""]
    }

    @objc func keySave(_ call: CAPPluginCall) {
        answer(call) {
            // Asked before anything is changed, so a phone with no face or fingerprint keeps the key it has.
            if call.getBool("guarded") ?? false, !LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) {
                throw Refused(errorDescription: "This phone has no face or fingerprint set up.")
            }
            SecItemDelete(self.query(call) as CFDictionary)
            var item = self.query(call)
            item[kSecValueData as String] = Data((call.getString("value") ?? "").utf8)
            if call.getBool("guarded") ?? false {
                // The current faces or fingers only: adding another one makes the phone forget the key.
                guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .biometryCurrentSet, nil) else { throw Refused(errorDescription: "This phone cannot ask for a face or fingerprint.") }
                item[kSecAttrAccessControl as String] = access
                item[kSecAttrLabel as String] = "guarded"
            } else {
                item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            }
            let status = SecItemAdd(item as CFDictionary, nil)
            guard status == errSecSuccess else { throw Refused(errorDescription: "The keychain did not keep the key (\(status)).") }
            return [:]
        }
    }

    @objc func keyState(_ call: CAPPluginCall) {
        answer(call) {
            var q = self.query(call)
            q[kSecReturnAttributes as String] = true
            let quiet = LAContext()
            quiet.interactionNotAllowed = true
            q[kSecUseAuthenticationContext as String] = quiet
            var found: CFTypeRef?
            let status = SecItemCopyMatching(q as CFDictionary, &found)
            if status == errSecInteractionNotAllowed { return ["state": "guarded"] }
            guard status == errSecSuccess else { return ["state": "none"] }
            return ["state": (found as? [String: Any])?[kSecAttrLabel as String] as? String == "guarded" ? "guarded" : "open"]
        }
    }

    @objc func keyLoad(_ call: CAPPluginCall) {
        // Its own queue: the question waits for the person, and Storage goes on meanwhile.
        answer(call, on: .global(qos: .userInitiated)) {
            var q = self.query(call)
            q[kSecReturnData as String] = true
            let context = LAContext()
            context.localizedReason = call.getString("title") ?? "Open Storage"
            context.localizedFallbackTitle = ""
            q[kSecUseAuthenticationContext as String] = context
            var found: CFTypeRef?
            guard SecItemCopyMatching(q as CFDictionary, &found) == errSecSuccess, let data = found as? Data, let text = String(data: data, encoding: .utf8) else { return ["value": NSNull()] }
            return ["value": text]
        }
    }

    @objc func keyRemove(_ call: CAPPluginCall) {
        answer(call) {
            let status = SecItemDelete(self.query(call) as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw Refused(errorDescription: "The keychain did not let go of the key (\(status)).") }
            return [:]
        }
    }

    @objc func keyReset(_ call: CAPPluginCall) {
        answer(call) {
            let status = SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "phone-keys"] as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw Refused(errorDescription: "The keychain did not let go of the keys (\(status)).") }
            return [:]
        }
    }

    @objc func biometrics(_ call: CAPPluginCall) {
        answer(call) {
            let context = LAContext()
            let ok = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
            return ["available": ok, "kind": context.biometryType == .faceID ? "face" : "touch"]
        }
    }

    // MARK: Requests to a host

    /// Refuses redirects, so a session or a password never follows to another address.
    private final class Straight: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
    }
    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpShouldSetCookies = false
        c.httpCookieAcceptPolicy = .never
        c.httpCookieStorage = nil
        c.urlCache = nil
        c.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        return URLSession(configuration: c, delegate: Straight(), delegateQueue: nil)
    }()

    private func request(_ call: CAPPluginCall) throws -> URLRequest {
        guard let url = URL(string: call.getString("url") ?? ""), ["http", "https"].contains(url.scheme?.lowercased() ?? "") else { throw Refused(errorDescription: "That is not a web address.") }
        var r = URLRequest(url: url, timeoutInterval: Double(call.getInt("timeout") ?? 30_000) / 1000)
        r.httpMethod = call.getString("method") ?? "GET"
        r.httpShouldHandleCookies = false
        for (k, v) in call.getObject("headers") ?? [:] { if let v = v as? String { r.setValue(v, forHTTPHeaderField: k) } }
        if call.getString("bytes") != nil { r.httpBody = try bytes(call, "bytes") } else if let text = call.getString("body") { r.httpBody = Data(text.utf8) }
        return r
    }

    @objc func http(_ call: CAPPluginCall) {
        do {
            session.dataTask(with: try request(call)) { data, response, error in
                guard let r = response as? HTTPURLResponse else {
                    let late = (error as? URLError)?.code == .timedOut
                    return call.reject(error?.localizedDescription ?? "No answer.", late ? "TIMEOUT" : "NETWORK")
                }
                // Foundation joins several cookies with commas; the host sends one.
                let cookie = r.value(forHTTPHeaderField: "Set-Cookie")
                call.resolve(["status": r.statusCode, "cookies": cookie.map { [$0] } ?? [], "type": r.value(forHTTPHeaderField: "Content-Type") ?? "", "bytes": (data ?? Data()).base64EncodedString()])
            }.resume()
        } catch { call.reject(error.localizedDescription, "NETWORK") }
    }

    // MARK: Saving a file where the person chooses

    private var outbox: URL { FileManager.default.temporaryDirectory.appendingPathComponent("outbox", isDirectory: true) }

    /// iOS asks where to save only once the file is whole, so it waits in a protected folder until then.
    @objc func saveStart(_ call: CAPPluginCall) {
        answer(call) {
            let id = UUID().uuidString
            let dir = self.outbox.appendingPathComponent(id, isDirectory: true)
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.completeUnlessOpen])
            let name = (call.getString("name") ?? "file").replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
            let url = dir.appendingPathComponent(name.isEmpty || name.hasPrefix(".") ? "file" + name : name, isDirectory: false)
            guard FileManager.default.createFile(atPath: url.path, contents: nil, attributes: [.protectionKey: FileProtectionType.completeUnlessOpen]) else { throw Refused(errorDescription: "The file could not be made.") }
            self.saves[id] = (url, try FileHandle(forWritingTo: url))
            return ["handle": id]
        }
    }

    @objc func saveAppend(_ call: CAPPluginCall) {
        answer(call) {
            guard let s = self.saves[call.getString("handle") ?? ""] else { throw Refused(errorDescription: "That file is not being saved.") }
            try s.handle.write(contentsOf: self.bytes(call, "data"))
            return [:]
        }
    }

    @objc func saveFrom(_ call: CAPPluginCall) {
        do {
            guard let s = disk.sync(execute: { saves[call.getString("handle") ?? ""] }) else { throw Refused(errorDescription: "That file is not being saved.") }
            session.downloadTask(with: try request(call)) { got, response, error in
                guard let got, let r = response as? HTTPURLResponse else { return call.reject(error?.localizedDescription ?? "No answer.") }
                guard (200 ..< 300).contains(r.statusCode) else { return call.reject("The host answered \(r.statusCode).") }
                do {
                    let from = try FileHandle(forReadingFrom: got)
                    defer { try? from.close() }
                    while let part = try from.read(upToCount: 1 << 20), !part.isEmpty { try s.handle.write(contentsOf: part) }
                    call.resolve()
                } catch { call.reject(error.localizedDescription) }
            }.resume()
        } catch { call.reject(error.localizedDescription) }
    }

    @objc func saveEnd(_ call: CAPPluginCall) {
        disk.async {
            guard let s = self.saves.removeValue(forKey: call.getString("handle") ?? "") else { return call.reject("That file is not being saved.") }
            try? s.handle.close()
            guard call.getBool("whole") ?? false else {
                try? FileManager.default.removeItem(at: s.url.deletingLastPathComponent())
                return call.resolve(["saved": false])
            }
            DispatchQueue.main.async {
                let picker = UIDocumentPickerViewController(forExporting: [s.url], asCopy: true)
                picker.delegate = self
                picker.presentationController?.delegate = self
                self.saveCall = call
                self.bridge?.viewController?.present(picker, animated: true)
            }
        }
    }

    private func saveDone(_ saved: Bool) {
        saveCall?.resolve(["saved": saved])
        saveCall = nil
        let outbox = self.outbox
        disk.async { if self.saves.isEmpty { try? FileManager.default.removeItem(at: outbox) } }
    }

    // MARK: The rest

    @objc func info(_ call: CAPPluginCall) {
        call.resolve(["platform": "ios", "version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "", "system": UIDevice.current.systemVersion, "signed": true])
    }

    @objc func cover(_ call: CAPPluginCall) { covered = call.getBool("on") ?? false; call.resolve() }
    @objc func leave(_ call: CAPPluginCall) { call.resolve() }

    /// Keeps an open Storage out of the picture that the app switcher shows.
    @objc private func away() {
        guard covered, shield == nil, let view = bridge?.viewController?.view else { return }
        let s = UIVisualEffectView(effect: UIBlurEffect(style: .systemThickMaterial))
        s.frame = view.bounds
        s.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(s)
        shield = s
    }
    @objc private func gone() { notifyListeners("away", data: [:]) }
    @objc private func back() { shield?.removeFromSuperview(); shield = nil; notifyListeners("back", data: [:]) }
}

extension PhonePlugin: UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { saveDone(true) }
    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { saveDone(false) }
    public func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { saveDone(false) }
}

/// The web view with the plugin above added to it.
class PhoneViewController: CAPBridgeViewController {
    override func capacitorDidLoad() { bridge?.registerPluginInstance(PhonePlugin()) }
}
