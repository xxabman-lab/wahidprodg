import Foundation
import CoreBluetooth
import Capacitor

/**
 * WahidProDG - ELM327 BLE plugin for iOS (CoreBluetooth).
 *
 * Supports all common BLE ELM327 GATT profiles:
 *   1. Standard FFF0 (write FFF2/FFF3, notify FFF1)
 *   2. HM-10 / Viecar FFE0 (write/notify FFE1)
 *   3. Vgate iCar Pro BLE4.0 (E7810A71-..., char BEF8D6C9-...)
 *   4. Nordic UART (6E400001-..., write 6E400002, notify 6E400003)
 */
@objc(ELM327BluetoothPlugin)
public class ELM327BluetoothPlugin: CAPPlugin, CAPBridgedPlugin, CBCentralManagerDelegate, CBPeripheralDelegate {
    public let identifier = "ELM327BluetoothPlugin"
    public let jsName = "ELM327Bluetooth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "checkPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listPairedDevices", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanForDevices", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disconnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isConnected", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getSignalStrength", returnType: CAPPluginReturnPromise)
    ]

    private static let TAG = "ELM327BT"

    private let serviceUUIDs = [
        CBUUID(string: "0000FFF0-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "0000FFE0-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "000018F0-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "E7810A71-73AE-499D-8C15-FAA9AEF0C3F2"),
        CBUUID(string: "6E400001-B5A3-F393-E0A9-E50E24DCCA9E")
    ]

    private let writeUUIDs = Set([
        CBUUID(string: "0000FFF2-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "0000FFF3-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "0000FFE1-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "00002AF1-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "BEF8D6C9-9C21-4C9E-B632-BD58C1009F9F"),
        CBUUID(string: "6E400002-B5A3-F393-E0A9-E50E24DCCA9E")
    ])

    private let notifyUUIDs = Set([
        CBUUID(string: "0000FFF1-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "0000FFE1-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "00002AF0-0000-1000-8000-00805F9B34FB"),
        CBUUID(string: "BEF8D6C9-9C21-4C9E-B632-BD58C1009F9F"),
        CBUUID(string: "6E400003-B5A3-F393-E0A9-E50E24DCCA9E")
    ])

    private let bleQueue = DispatchQueue(label: "wahidpro.elm327bt.ble")
    private let sendQueue = DispatchQueue(label: "wahidpro.elm327bt.cmd")

    private var central: CBCentralManager?
    private var discovered: [String: CBPeripheral] = [:]
    private var peripheral: CBPeripheral?
    private var writeChar: CBCharacteristic?
    private var notifyChar: CBCharacteristic?
    private var connected = false

    private var powerOnWaiters: [(Bool) -> Void] = []
    private var connectCall: CAPPluginCall?
    private var scanCall: CAPPluginCall?
    private var rssiCall: CAPPluginCall?

    private let rxLock = NSLock()
    private var rxBuffer = Data()
    private var activeRxSem: DispatchSemaphore?
    private var activeGotPrompt = false

    // MARK: - Permissions

    @objc override public func checkPermissions(_ call: CAPPluginCall) {
        let stateStr: String
        if #available(iOS 13.1, *) {
            switch CBManager.authorization {
            case .allowedAlways: stateStr = "granted"
            case .denied, .restricted: stateStr = "denied"
            default: stateStr = "prompt"
            }
        } else {
            stateStr = "granted"
        }
        call.resolve(["scan": stateStr, "connect": stateStr])
    }

    @objc override public func requestPermissions(_ call: CAPPluginCall) {
        waitForPoweredOn { _ in
            self.checkPermissions(call)
        }
    }

    // MARK: - Discovery

    @objc func listPairedDevices(_ call: CAPPluginCall) {
        call.resolve(["devices": [] as [Any]])
    }

    @objc func scanForDevices(_ call: CAPPluginCall) {
        waitForPoweredOn { ok in
            guard ok, let central = self.central else {
                call.reject("البلوتوث مغلق أو غير مصرح به في إعدادات الآيفون")
                return
            }
            self.discovered.removeAll()
            self.scanCall = call
            central.scanForPeripherals(withServices: self.serviceUUIDs, options: [CBCentralManagerScanOptionAllowDuplicatesKey: false])

            self.bleQueue.asyncAfter(deadline: .now() + 5.0) { [weak self] in
                guard let self = self, let sc = self.scanCall else { return }
                central.stopScan()
                let devices = self.discovered.values.map { p -> [String: Any] in
                    ["name": p.name ?? "ELM327 BLE", "address": p.identifier.uuidString, "isOBD": true]
                }
                sc.resolve(["devices": devices])
                self.scanCall = nil
            }
        }
    }

    // MARK: - Connect / Disconnect

    @objc func connect(_ call: CAPPluginCall) {
        let targetId = call.getString("address")

        waitForPoweredOn { ok in
            guard ok, let central = self.central else {
                call.reject("البلوتوث مغلق أو غير مصرح به في إعدادات الآيفون")
                return
            }
            self.disconnectInternal()
            self.connectCall = call

            if let tid = targetId, let existing = self.discovered[tid] {
                self.peripheral = existing
                existing.delegate = self
                central.connect(existing, options: nil)
                return
            }

            if let tid = targetId, let uuid = UUID(uuidString: tid),
               let known = central.retrievePeripherals(withIdentifiers: [uuid]).first {
                self.discovered[tid] = known
                self.peripheral = known
                known.delegate = self
                central.connect(known, options: nil)
                return
            }

            // Scan for first matching ELM327 BLE device
            central.scanForPeripherals(withServices: self.serviceUUIDs, options: nil)
            self.bleQueue.asyncAfter(deadline: .now() + 8.0) { [weak self] in
                guard let self = self, let cc = self.connectCall else { return }
                central.stopScan()
                self.connectCall = nil
                cc.reject("لم يتم العثور على قطعة ELM327 BLE قريبة")
            }
        }
    }

    @objc func disconnect(_ call: CAPPluginCall) {
        bleQueue.async { [weak self] in
            if let p = self?.peripheral, let c = self?.central {
                c.cancelPeripheralConnection(p)
            }
            self?.disconnectInternal()
            call.resolve()
        }
    }

    @objc func isConnected(_ call: CAPPluginCall) {
        call.resolve(["connected": connected])
    }

    // MARK: - Send (Serialized)

    @objc func send(_ call: CAPPluginCall) {
        guard let command = call.getString("command") else {
            call.reject("command is required")
            return
        }
        let timeoutMs = max(1000, min(call.getInt("timeout") ?? 5000, 30000))

        sendQueue.async { [weak self] in
            guard let self = self, self.connected, let p = self.peripheral, let wc = self.writeChar else {
                call.reject("Not connected")
                return
            }

            let start = Date()
            var data = command.data(using: .ascii) ?? Data()
            data.append(0x0D)

            let sem = DispatchSemaphore(value: 0)
            self.rxLock.lock()
            self.rxBuffer.removeAll()
            self.activeGotPrompt = false
            self.activeRxSem = sem
            self.rxLock.unlock()

            let writeType: CBCharacteristicWriteType = wc.properties.contains(.write) ? .withResponse : .withoutResponse
            p.writeValue(data, for: wc, type: writeType)

            _ = sem.wait(timeout: .now() + .milliseconds(timeoutMs))

            self.rxLock.lock()
            let text = String(data: self.rxBuffer, encoding: .ascii) ?? String(decoding: self.rxBuffer, as: UTF8.self)
            let timedOut = !self.activeGotPrompt
            self.activeRxSem = nil
            self.rxLock.unlock()

            let clean = text.replacingOccurrences(of: ">", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
            call.resolve([
                "response": clean,
                "timeout": timedOut,
                "latencyMs": Int(Date().timeIntervalSince(start) * 1000)
            ])
        }
    }

    // MARK: - CBCentralManagerDelegate

    public func centralManagerDidUpdateState(_ central: CBCentralManager) {
        let ready = (central.state == .poweredOn)
        if central.state != .unknown && central.state != .resetting {
            let waiters = powerOnWaiters
            powerOnWaiters.removeAll()
            waiters.forEach { $0(ready) }
        }
        if !ready && central.state != .unknown && central.state != .resetting {
            if let cc = connectCall {
                connectCall = nil
                cc.reject("البلوتوث غير مفعل")
            }
            disconnectInternal()
        }
    }

    public func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        let id = peripheral.identifier.uuidString
        discovered[id] = peripheral
        peripheral.delegate = self

        if connectCall != nil && self.peripheral == nil {
            self.peripheral = peripheral
            central.stopScan()
            central.connect(peripheral, options: nil)
        }
    }

    public func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        peripheral.discoverServices(serviceUUIDs)
    }

    public func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        if let cc = connectCall {
            connectCall = nil
            cc.reject("فشل اتصال البلوتوث: \(error?.localizedDescription ?? "unknown")")
        }
        disconnectInternal()
    }

    public func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        disconnectInternal()
    }

    // MARK: - CBPeripheralDelegate

    public func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        if let error = error {
            if let cc = connectCall { connectCall = nil; cc.reject(error.localizedDescription) }
            return
        }
        guard let services = peripheral.services, !services.isEmpty else {
            if let cc = connectCall { connectCall = nil; cc.reject("لم يتم العثور على خدمة ELM327 BLE") }
            return
        }
        for s in services {
            peripheral.discoverCharacteristics(nil, for: s)
        }
    }

    public func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        if let error = error {
            if let cc = connectCall { connectCall = nil; cc.reject(error.localizedDescription) }
            return
        }
        guard let chars = service.characteristics else { return }

        for c in chars {
            if writeUUIDs.contains(c.uuid) || c.properties.contains(.write) || c.properties.contains(.writeWithoutResponse) {
                if writeChar == nil || writeUUIDs.contains(c.uuid) { writeChar = c }
            }
            if notifyUUIDs.contains(c.uuid) || c.properties.contains(.notify) || c.properties.contains(.indicate) {
                if notifyChar == nil || notifyUUIDs.contains(c.uuid) {
                    notifyChar = c
                    peripheral.setNotifyValue(true, for: c)
                }
            }
        }

        if writeChar != nil && notifyChar != nil {
            connected = true
            if let cc = connectCall {
                connectCall = nil
                cc.resolve([
                    "connected": true,
                    "name": peripheral.name ?? "ELM327 BLE",
                    "address": peripheral.identifier.uuidString
                ])
            }
        }
    }

    public func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard let data = characteristic.value else { return }
        rxLock.lock()
        rxBuffer.append(data)
        let text = String(data: rxBuffer, encoding: .ascii) ?? String(decoding: rxBuffer, as: UTF8.self)
        if text.contains(">") {
            activeGotPrompt = true
            let sem = activeRxSem
            rxLock.unlock()
            sem?.signal()
        } else {
            rxLock.unlock()
        }
    }

    @objc func getSignalStrength(_ call: CAPPluginCall) {
        if connected, let p = peripheral {
            self.rssiCall = call
            p.readRSSI()
        } else {
            call.resolve(["supported": false, "rssi": -60, "transport": "ble", "connected": false])
        }
    }

    public func peripheral(_ peripheral: CBPeripheral, didReadRSSI RSSI: NSNumber, error: Error?) {
        if let rc = rssiCall {
            rssiCall = nil
            rc.resolve([
                "supported": error == nil,
                "rssi": RSSI.intValue,
                "transport": "ble",
                "connected": connected
            ])
        }
    }

    // MARK: - Helpers

    private func waitForPoweredOn(_ cb: @escaping (Bool) -> Void) {
        bleQueue.async { [weak self] in
            guard let self = self else { cb(false); return }
            if self.central == nil {
                self.central = CBCentralManager(delegate: self, queue: self.bleQueue)
            }
            guard let central = self.central else { cb(false); return }
            if central.state == .poweredOn {
                cb(true)
            } else if central.state == .unknown || central.state == .resetting {
                self.powerOnWaiters.append(cb)
                self.bleQueue.asyncAfter(deadline: .now() + 3.0) {
                    if !self.powerOnWaiters.isEmpty {
                        let waiters = self.powerOnWaiters
                        self.powerOnWaiters.removeAll()
                        let ok = (self.central?.state == .poweredOn)
                        waiters.forEach { $0(ok) }
                    }
                }
            } else {
                cb(false)
            }
        }
    }

    private func disconnectInternal() {
        connected = false
        peripheral = nil
        writeChar = nil
        notifyChar = nil
        rxLock.lock()
        rxBuffer.removeAll()
        let sem = activeRxSem
        activeRxSem = nil
        rxLock.unlock()
        sem?.signal()
    }
}
