import Foundation
import UIKit
import Network
import Capacitor

/**
 * WahidProDG - ELM327 WiFi (raw TCP) plugin for iOS.
 *
 * Uses Apple Network.framework (NWConnection) for direct TCP sockets to
 * WiFi ELM327 OBD-II adapters (e.g. 192.168.0.10:35000).
 * Conforms to Capacitor 6 CAPBridgedPlugin.
 */
@objc(ELM327Plugin)
public class ELM327Plugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ELM327Plugin"
    public let jsName = "ELM327"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disconnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "autoConnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isConnected", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getWifiStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openWifiSettings", returnType: CAPPluginReturnPromise)
    ]

    private static let TAG = "ELM327Plugin"
    private static let COMMON_HOSTS = [
        "192.168.0.10", "192.168.4.1", "192.168.0.74",
        "192.168.1.10", "192.168.0.1", "192.168.1.1", "10.10.100.254"
    ]
    private static let COMMON_PORTS: [Int] = [35000, 23, 8888, 2000, 8899]

    private let commandQueue = DispatchQueue(label: "wahidpro.elm327.cmd")
    private let ioQueue = DispatchQueue(label: "wahidpro.elm327.io")
    private var connection: NWConnection?
    private var connected = false
    private var activeHost = ""
    private var activePort = 0

    deinit {
        disconnectInternal()
    }

    // MARK: - WiFi Diagnostics

    private func inspectWifiInterfaces() -> (connected: Bool, phoneIp: String, vpnActive: Bool) {
        var phoneIp = ""
        var vpnActive = false

        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddr) == 0, let firstAddr = ifaddr else {
            return (false, "", false)
        }
        defer { freeifaddrs(ifaddr) }

        for ptr in sequence(first: firstAddr, next: { $0.pointee.ifa_next }) {
            let iface = ptr.pointee
            let flags = Int32(iface.ifa_flags)
            guard (flags & IFF_UP) != 0, let addrPtr = iface.ifa_addr else { continue }

            let name = String(cString: iface.ifa_name)
            if name.hasPrefix("utun") || name.hasPrefix("ipsec") || name.hasPrefix("ppp") {
                vpnActive = true
            }

            if name == "en0" && addrPtr.pointee.sa_family == UInt8(AF_INET) {
                var hostBuf = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                if getnameinfo(addrPtr, socklen_t(addrPtr.pointee.sa_len), &hostBuf, socklen_t(hostBuf.count), nil, 0, NI_NUMERICHOST) == 0 {
                    phoneIp = String(cString: hostBuf)
                }
            }
        }

        return (!phoneIp.isEmpty, phoneIp, vpnActive)
    }

    private func guessGateway(from phoneIp: String) -> String {
        let parts = phoneIp.split(separator: ".")
        guard parts.count == 4 else { return "" }
        let prefix = "\(parts[0]).\(parts[1]).\(parts[2])."
        if parts[0] == "192" && parts[1] == "168" && parts[2] == "4" {
            return prefix + "1"
        }
        if parts[0] == "10" && parts[1] == "10" && parts[2] == "100" {
            return prefix + "254"
        }
        return prefix + "10"
    }

    @objc func getWifiStatus(_ call: CAPPluginCall) {
        let info = inspectWifiInterfaces()
        let gw = guessGateway(from: info.phoneIp)
        call.resolve([
            "wifiEnabled": true,
            "wifiConnected": info.connected,
            "hasIpv4": info.connected,
            "phoneIp": info.phoneIp,
            "gateway": gw,
            "vpnActive": info.vpnActive,
            "socketConnected": connected,
            "host": activeHost,
            "port": activePort
        ])
    }

    @objc func openWifiSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString), UIApplication.shared.canOpenURL(url) {
                UIApplication.shared.open(url, options: [:]) { ok in
                    call.resolve(["opened": ok])
                }
            } else {
                call.resolve(["opened": false])
            }
        }
    }

    // MARK: - Connect / Disconnect

    @objc func connect(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.0.10"
        let port = numberValue(from: call, key: "port", defaultValue: 35000)
        let timeoutMs = max(1500, min(numberValue(from: call, key: "timeoutMs", defaultValue: 6000), 15000))

        commandQueue.async { [weak self] in
            guard let self = self else { return }
            self.disconnectInternal()

            guard let endpoint = self.makeEndpoint(host: host, port: port) else {
                call.reject("Invalid host/port: \(host):\(port)")
                return
            }

            let params = NWParameters.tcp
            if host != "127.0.0.1" && host != "localhost" {
                params.requiredInterfaceType = .wifi
            }
            if let tcpOpts = params.defaultProtocolStack.transportProtocol as? NWProtocolTCP.Options {
                tcpOpts.noDelay = true
            }

            let conn = NWConnection(to: endpoint, using: params)
            self.connection = conn

            let lock = NSLock()
            var settled = false
            let sem = DispatchSemaphore(value: 0)
            var errorMsg: String?

            conn.stateUpdateHandler = { [weak self] state in
                guard let self = self else { return }
                switch state {
                case .ready:
                    lock.lock()
                    if !settled {
                        settled = true
                        self.connected = true
                        self.activeHost = host
                        self.activePort = port
                        lock.unlock()
                        sem.signal()
                    } else {
                        lock.unlock()
                    }
                case .failed(let err):
                    lock.lock()
                    self.connected = false
                    if !settled {
                        settled = true
                        errorMsg = err.localizedDescription
                        lock.unlock()
                        sem.signal()
                    } else {
                        lock.unlock()
                    }
                case .waiting(let err):
                    print("[\(Self.TAG)] Waiting for route: \(err)")
                case .cancelled:
                    lock.lock()
                    self.connected = false
                    if !settled {
                        settled = true
                        errorMsg = "Connection cancelled"
                        lock.unlock()
                        sem.signal()
                    } else {
                        lock.unlock()
                    }
                default:
                    break
                }
            }

            conn.start(queue: self.ioQueue)
            let waitResult = sem.wait(timeout: .now() + .milliseconds(timeoutMs))

            lock.lock()
            let didSettle = settled
            settled = true
            lock.unlock()

            if waitResult == .timedOut || !didSettle || !self.connected {
                let wifiInfo = self.inspectWifiInterfaces()
                self.disconnectInternal()
                if !wifiInfo.connected {
                    call.reject("الآيفون غير متصل بشبكة WiFi الخاصة بالقطعة (اتصل بـ WiFi_OBDII من الإعدادات ثم أعد المحاولة)")
                } else {
                    call.reject("تعذر الاتصال بـ \(host):\(port) (\(errorMsg ?? "انتهت المهلة - تأكد من إذن الشبكة المحلية"))")
                }
                return
            }

            let wifiInfo = self.inspectWifiInterfaces()
            call.resolve([
                "connected": true,
                "host": host,
                "port": port,
                "wifiBound": true,
                "phoneIp": wifiInfo.phoneIp,
                "gateway": self.guessGateway(from: wifiInfo.phoneIp)
            ])
        }
    }

    @objc func disconnect(_ call: CAPPluginCall) {
        commandQueue.async { [weak self] in
            self?.disconnectInternal()
            call.resolve()
        }
    }

    @objc func isConnected(_ call: CAPPluginCall) {
        call.resolve([
            "connected": connected,
            "host": activeHost,
            "port": activePort
        ])
    }

    // MARK: - Send (Strictly Serialized)

    @objc func send(_ call: CAPPluginCall) {
        guard let command = call.getString("command") else {
            call.reject("command is required")
            return
        }
        let timeoutMs = max(1000, min(numberValue(from: call, key: "timeout", defaultValue: 5000), 30000))

        commandQueue.async { [weak self] in
            guard let self = self, let conn = self.connection, self.connected else {
                call.reject("Not connected")
                return
            }

            let start = Date()
            var data = command.data(using: .ascii) ?? Data()
            data.append(0x0D)

            let sendSem = DispatchSemaphore(value: 0)
            var writeErr: Error?
            conn.send(content: data, completion: .contentProcessed { err in
                writeErr = err
                sendSem.signal()
            })
            _ = sendSem.wait(timeout: .now() + .seconds(3))

            if let writeErr = writeErr {
                self.disconnectInternal()
                call.reject("Send failed: \(writeErr.localizedDescription)")
                return
            }

            let (resp, timedOut, readErr) = self.readUntilPromptSync(conn: conn, timeoutMs: timeoutMs)
            if let readErr = readErr {
                self.disconnectInternal()
                call.reject("Send failed: \(readErr.localizedDescription)")
                return
            }

            let clean = resp.replacingOccurrences(of: ">", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
            let latencyMs = Int(Date().timeIntervalSince(start) * 1000)
            call.resolve([
                "response": clean,
                "timeout": timedOut,
                "latencyMs": latencyMs
            ])
        }
    }

    private func readUntilPromptSync(conn: NWConnection, timeoutMs: Int) -> (String, Bool, Error?) {
        var buffer = Data()
        let lock = NSLock()
        var finished = false
        var readErr: Error?
        var gotPrompt = false
        let doneSem = DispatchSemaphore(value: 0)

        let start = Date()
        var deadline = start.addingTimeInterval(Double(timeoutMs) / 1000.0)
        var extendedForSearch = false

        func receiveNext() {
            lock.lock()
            let done = finished
            let remaining = deadline.timeIntervalSinceNow
            if done {
                lock.unlock()
                return
            }
            if remaining <= 0 {
                finished = true
                lock.unlock()
                doneSem.signal()
                return
            }
            lock.unlock()

            conn.receive(minimumIncompleteLength: 1, maximumLength: 1024) { content, _, isComplete, error in
                lock.lock()
                if finished {
                    lock.unlock()
                    return
                }
                if let error = error {
                    readErr = error
                    finished = true
                    lock.unlock()
                    doneSem.signal()
                    return
                }
                if let content = content {
                    buffer.append(content)
                }
                let text = String(data: buffer, encoding: .ascii) ?? String(decoding: buffer, as: UTF8.self)
                if !extendedForSearch {
                    let up = text.uppercased()
                    if up.contains("SEARCHING") || up.contains("BUS INIT") {
                        extendedForSearch = true
                        let minExt = start.addingTimeInterval(max(Double(timeoutMs) / 1000.0, 12.0))
                        if minExt > deadline { deadline = minExt }
                    }
                }
                if text.contains(">") || isComplete {
                    gotPrompt = text.contains(">")
                    finished = true
                    lock.unlock()
                    doneSem.signal()
                    return
                }
                lock.unlock()
                receiveNext()
            }
        }

        receiveNext()
        _ = doneSem.wait(timeout: .now() + .milliseconds(max(timeoutMs, 13000)))

        lock.lock()
        finished = true
        let text = String(data: buffer, encoding: .ascii) ?? String(decoding: buffer, as: UTF8.self)
        let timedOut = !gotPrompt
        let finalErr = readErr
        lock.unlock()

        return (text, timedOut, finalErr)
    }

    // MARK: - Parallel AutoConnect

    @objc func autoConnect(_ call: CAPPluginCall) {
        let preferredHost = call.getString("preferredHost") ?? ""
        let preferredPort = numberValue(from: call, key: "preferredPort", defaultValue: 0)

        commandQueue.async { [weak self] in
            guard let self = self else { return }
            let wifiInfo = self.inspectWifiInterfaces()
            let gw = self.guessGateway(from: wifiInfo.phoneIp)

            var hosts: [String] = []
            func addHost(_ h: String) {
                let clean = h.trimmingCharacters(in: .whitespacesAndNewlines)
                if !clean.isEmpty && !hosts.contains(clean) { hosts.append(clean) }
            }

            addHost(preferredHost)
            addHost(gw)
            if !wifiInfo.phoneIp.isEmpty {
                let parts = wifiInfo.phoneIp.split(separator: ".")
                if parts.count == 4 {
                    let prefix = "\(parts[0]).\(parts[1]).\(parts[2])."
                    addHost(prefix + "10")
                    addHost(prefix + "1")
                    addHost(prefix + "74")
                    addHost(prefix + "254")
                }
            }
            for h in Self.COMMON_HOSTS { addHost(h) }

            var ports: [Int] = []
            if preferredPort > 0 { ports.append(preferredPort) }
            for p in Self.COMMON_PORTS {
                if !ports.contains(p) { ports.append(p) }
            }

            // Fast probe on preferred/gateway first
            if !preferredHost.isEmpty && preferredPort > 0 && self.probeTCP(host: preferredHost, port: preferredPort, timeoutMs: 650) {
                call.resolve(["found": true, "host": preferredHost, "port": preferredPort, "gateway": gw, "phoneIp": wifiInfo.phoneIp, "wifi": wifiInfo.connected])
                return
            }

            let group = DispatchGroup()
            let resultLock = NSLock()
            var winner: (String, Int)?

            for h in hosts {
                for p in ports {
                    group.enter()
                    DispatchQueue.global(qos: .userInitiated).async {
                        if self.probeTCP(host: h, port: p, timeoutMs: 700) {
                            resultLock.lock()
                            if winner == nil { winner = (h, p) }
                            resultLock.unlock()
                        }
                        group.leave()
                    }
                }
            }

            _ = group.wait(timeout: .now() + 2.5)
            resultLock.lock()
            let found = winner
            resultLock.unlock()

            if let found = found {
                call.resolve([
                    "found": true,
                    "host": found.0,
                    "port": found.1,
                    "gateway": gw,
                    "phoneIp": wifiInfo.phoneIp,
                    "wifi": wifiInfo.connected
                ])
            } else {
                call.resolve([
                    "found": false,
                    "gateway": gw,
                    "phoneIp": wifiInfo.phoneIp,
                    "wifi": wifiInfo.connected,
                    "hasIpv4": wifiInfo.connected
                ])
            }
        }
    }

    private func probeTCP(host: String, port: Int, timeoutMs: Int) -> Bool {
        guard let endpoint = makeEndpoint(host: host, port: port) else { return false }
        let probe = NWConnection(to: endpoint, using: .tcp)
        let sem = DispatchSemaphore(value: 0)
        let lock = NSLock()
        var settled = false
        var success = false

        probe.stateUpdateHandler = { state in
            lock.lock()
            if settled { lock.unlock(); return }
            switch state {
            case .ready:
                settled = true
                success = true
                lock.unlock()
                sem.signal()
            case .failed, .cancelled:
                settled = true
                lock.unlock()
                sem.signal()
            default:
                lock.unlock()
            }
        }
        probe.start(queue: DispatchQueue.global(qos: .utility))
        _ = sem.wait(timeout: .now() + .milliseconds(timeoutMs))
        lock.lock()
        settled = true
        lock.unlock()
        probe.cancel()
        return success
    }

    // MARK: - Helpers

    private func numberValue(from call: CAPPluginCall, key: String, defaultValue: Int) -> Int {
        if let number = call.options[key] as? NSNumber { return number.intValue }
        if let intVal = call.options[key] as? Int { return intVal }
        if let stringVal = call.options[key] as? String, let parsed = Int(stringVal) { return parsed }
        return defaultValue
    }

    private func makeEndpoint(host: String, port: Int) -> NWEndpoint? {
        guard let portValue = NWEndpoint.Port(rawValue: UInt16(clamping: port)) else { return nil }
        return NWEndpoint.hostPort(host: NWEndpoint.Host(host), port: portValue)
    }

    private func disconnectInternal() {
        connected = false
        activeHost = ""
        activePort = 0
        connection?.stateUpdateHandler = nil
        connection?.cancel()
        connection = nil
    }
}
