package com.wahid.prodg.plugins;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothSocket;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * WahidProDG v8.1 - Unified Dual-Stack ELM327 Bluetooth Plugin for Android:
 *   1. Classic Bluetooth SPP (RFCOMM UUID 00001101) — ELM327 v1.5 / v2.1, OBDII, Konnwei, V-LINK
 *   2. Native Android BLE 4.0/5.0 GATT — Vgate iCar Pro, Veepeak BLE, OBDLink CX, ELM327 BLE 4.0
 *      Supports ALL 5 ELM327 GATT UUID profiles (FFF0, FFE0, 18F0/2AF1/2AF0, E7810A71, 6E400001)
 *   3. Smart Auto-Fallback: If Classic SPP fails on a dual-mode or BLE adapter, automatically
 *      switches to Native BLE GATT seamlessly so the adapter's Green/Blue TX/RX LEDs blink!
 */
@CapacitorPlugin(
    name = "ELM327Bluetooth",
    permissions = {
        @Permission(alias = "scan", strings = { Manifest.permission.BLUETOOTH_SCAN }),
        @Permission(alias = "connect", strings = { Manifest.permission.BLUETOOTH_CONNECT }),
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION })
    }
)
public class ELM327BluetoothPlugin extends Plugin {

    private static final String TAG = "ELM327BT";
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final UUID CCCD_UUID = UUID.fromString("00002902-0000-1000-8000-00805F9B34FB");

    private static final List<UUID> BLE_SERVICE_UUIDS = Arrays.asList(
        UUID.fromString("0000FFF0-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("0000FFE0-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("000018F0-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("E7810A71-73AE-499D-8C15-FAA9AEF0C3F2"),
        UUID.fromString("6E400001-B5A3-F393-E0A9-E50E24DCCA9E")
    );

    private static final List<UUID> BLE_WRITE_UUIDS = Arrays.asList(
        UUID.fromString("0000FFF2-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("0000FFF3-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("0000FFE1-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("00002AF1-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("BEF8D6C9-9C21-4C9E-B632-BD58C1009F9F"),
        UUID.fromString("6E400002-B5A3-F393-E0A9-E50E24DCCA9E")
    );

    private static final List<UUID> BLE_NOTIFY_UUIDS = Arrays.asList(
        UUID.fromString("0000FFF1-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("0000FFE1-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("00002AF0-0000-1000-8000-00805F9B34FB"),
        UUID.fromString("BEF8D6C9-9C21-4C9E-B632-BD58C1009F9F"),
        UUID.fromString("6E400003-B5A3-F393-E0A9-E50E24DCCA9E")
    );

    private static final String[] OBD_NAME_HINTS = {
        "obd", "elm", "v-link", "vlink", "vgate", "veepeak", "carista", "torque",
        "obdlink", "scanlink", "konnwei", "icar", "hhobd", "bimmer", "mucar",
        "thinkcar", "kingbolen", "autel", "ios-vlink", "android-vlink", "chx", "spp", "viecar", "kw90"
    };
    private static final int DEFAULT_TIMEOUT_MS = 5000;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private BluetoothAdapter adapter;

    // Classic SPP state
    private BluetoothSocket socket;
    private InputStream in;
    private OutputStream out;

    // Native BLE GATT state
    private BluetoothGatt bleGatt;
    private BluetoothGattCharacteristic bleWriteChar;
    private BluetoothGattCharacteristic bleNotifyChar;
    private final Object bleRxLock = new Object();
    private final StringBuilder bleRxBuf = new StringBuilder();
    private volatile CountDownLatch blePromptLatch = null;
    private volatile int lastBleRssi = -55;
    private volatile CountDownLatch bleRssiLatch = null;
    private volatile boolean usingBle = false;

    // Discovered BLE cache (address -> name)
    private final Map<String, String> discoveredBle = new LinkedHashMap<>();

    private volatile boolean connected = false;
    private volatile String activeName = "";
    private volatile String activeAddress = "";

    @Override
    protected void handleOnDestroy() {
        disconnectInternal();
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @Override
    @PluginMethod
    public void checkPermissions(PluginCall call) {
        call.resolve(buildPermissionStateObject());
    }

    @Override
    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (hasRuntimePermissions()) {
            call.resolve(buildPermissionStateObject());
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            requestPermissionForAliases(new String[]{"scan", "connect"}, call, "bluetoothPermsCallback");
        } else {
            requestPermissionForAliases(new String[]{"location"}, call, "bluetoothPermsCallback");
        }
    }

    @PermissionCallback
    private void bluetoothPermsCallback(PluginCall call) {
        call.resolve(buildPermissionStateObject());
    }

    private JSObject buildPermissionStateObject() {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ret.put("scan", isPermGranted(Manifest.permission.BLUETOOTH_SCAN) ? PermissionState.GRANTED.toString() : PermissionState.PROMPT.toString());
            ret.put("connect", isPermGranted(Manifest.permission.BLUETOOTH_CONNECT) ? PermissionState.GRANTED.toString() : PermissionState.PROMPT.toString());
        } else {
            String loc = isPermGranted(Manifest.permission.ACCESS_FINE_LOCATION) ? PermissionState.GRANTED.toString() : PermissionState.PROMPT.toString();
            ret.put("scan", loc);
            ret.put("connect", PermissionState.GRANTED.toString());
        }
        return ret;
    }

    private boolean isPermGranted(String perm) {
        return ContextCompat.checkSelfPermission(getContext(), perm) == PackageManager.PERMISSION_GRANTED;
    }

    /**
     * List paired Classic Bluetooth devices + any previously discovered BLE OBD adapters.
     */
    @SuppressLint("MissingPermission")
    @PluginMethod
    public void listPairedDevices(PluginCall call) {
        if (!ensureAdapter(call)) return;
        if (!hasRuntimePermissions()) {
            call.reject("يجب منح صلاحية البلوتوث أولاً (Bluetooth permissions not granted)");
            return;
        }

        executor.execute(() -> {
            try {
                JSArray devices = new JSArray();
                Map<String, Boolean> added = new LinkedHashMap<>();
                Set<BluetoothDevice> paired = adapter.getBondedDevices();
                if (paired != null) {
                    // Put OBD-looking adapters FIRST
                    for (BluetoothDevice d : paired) {
                        String name = safeName(d);
                        if (isObdName(name)) {
                            devices.put(makeDevObj(name, d.getAddress(), true, d.getType() == BluetoothDevice.DEVICE_TYPE_LE ? "ble" : "classic"));
                            added.put(d.getAddress(), true);
                        }
                    }
                    for (BluetoothDevice d : paired) {
                        if (added.containsKey(d.getAddress())) continue;
                        String name = safeName(d);
                        devices.put(makeDevObj(name, d.getAddress(), false, d.getType() == BluetoothDevice.DEVICE_TYPE_LE ? "ble" : "classic"));
                        added.put(d.getAddress(), true);
                    }
                }
                synchronized (discoveredBle) {
                    for (Map.Entry<String, String> entry : discoveredBle.entrySet()) {
                        if (added.containsKey(entry.getKey())) continue;
                        devices.put(makeDevObj(entry.getValue(), entry.getKey(), isObdName(entry.getValue()), "ble"));
                    }
                }
                JSObject ret = new JSObject();
                ret.put("devices", devices);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to list devices: " + e.getMessage());
            }
        });
    }

    /**
     * Actively scans nearby BLE 4.0/5.0 OBD-II adapters (3.5s) AND merges paired Classic SPP devices!
     */
    @SuppressLint("MissingPermission")
    @PluginMethod
    public void scanForDevices(PluginCall call) {
        if (!ensureAdapter(call)) return;
        if (!hasRuntimePermissions()) {
            call.reject("يجب منح صلاحية البحث عن البلوتوث أولاً");
            return;
        }

        BluetoothLeScanner scanner = adapter.getBluetoothLeScanner();
        if (scanner == null) {
            listPairedDevices(call);
            return;
        }

        final Map<String, String> foundNow = new LinkedHashMap<>();
        final ScanCallback cb = new ScanCallback() {
            @Override
            public void onScanResult(int callbackType, ScanResult result) {
                if (result == null || result.getDevice() == null) return;
                BluetoothDevice d = result.getDevice();
                String name = safeName(d);
                if ("Unknown".equals(name) && result.getScanRecord() != null && result.getScanRecord().getDeviceName() != null) {
                    name = result.getScanRecord().getDeviceName();
                }
                boolean hasObdUuid = false;
                if (result.getScanRecord() != null && result.getScanRecord().getServiceUuids() != null) {
                    for (android.os.ParcelUuid pu : result.getScanRecord().getServiceUuids()) {
                        if (pu != null && BLE_SERVICE_UUIDS.contains(pu.getUuid())) {
                            hasObdUuid = true;
                            break;
                        }
                    }
                }
                if (hasObdUuid || isObdName(name)) {
                    synchronized (foundNow) { foundNow.put(d.getAddress(), name); }
                    synchronized (discoveredBle) { discoveredBle.put(d.getAddress(), name); }
                }
            }
        };

        try {
            ScanSettings settings = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build();
            scanner.startScan(null, settings, cb);
        } catch (Exception e) {
            Log.w(TAG, "BLE scan failed: " + e.getMessage());
            listPairedDevices(call);
            return;
        }

        mainHandler.postDelayed(() -> {
            try { scanner.stopScan(cb); } catch (Exception ignored) {}
            executor.execute(() -> {
                JSArray devices = new JSArray();
                Map<String, Boolean> added = new LinkedHashMap<>();
                // 1. Live BLE OBD adapters first
                synchronized (foundNow) {
                    for (Map.Entry<String, String> e : foundNow.entrySet()) {
                        devices.put(makeDevObj(e.getValue() + " [BLE]", e.getKey(), true, "ble"));
                        added.put(e.getKey(), true);
                    }
                }
                // 2. Paired Classic OBD adapters
                Set<BluetoothDevice> paired = adapter.getBondedDevices();
                if (paired != null) {
                    for (BluetoothDevice d : paired) {
                        if (added.containsKey(d.getAddress())) continue;
                        String name = safeName(d);
                        if (isObdName(name)) {
                            devices.put(makeDevObj(name + " [SPP]", d.getAddress(), true, "classic"));
                            added.put(d.getAddress(), true);
                        }
                    }
                    for (BluetoothDevice d : paired) {
                        if (added.containsKey(d.getAddress())) continue;
                        String name = safeName(d);
                        devices.put(makeDevObj(name, d.getAddress(), false, "classic"));
                        added.put(d.getAddress(), true);
                    }
                }
                JSObject ret = new JSObject();
                ret.put("devices", devices);
                call.resolve(ret);
            });
        }, 3500);
    }

    private JSObject makeDevObj(String name, String address, boolean isObd, String mode) {
        JSObject dev = new JSObject();
        dev.put("name", name);
        dev.put("address", address);
        dev.put("isOBD", isObd);
        dev.put("mode", mode);
        return dev;
    }

    /**
     * Connects to either Classic SPP or Native BLE GATT ELM327 adapter with automatic fallback.
     */
    @SuppressLint("MissingPermission")
    @PluginMethod
    public void connect(PluginCall call) {
        if (!ensureAdapter(call)) return;
        if (!hasRuntimePermissions()) {
            call.reject("يجب منح صلاحية البلوتوث أولاً (Bluetooth permissions not granted)");
            return;
        }

        final String reqAddress = call.getString("address", null);
        final String reqMode = call.getString("mode", "auto"); // "auto" | "classic" | "ble"

        executor.execute(() -> {
            try {
                disconnectInternal();

                BluetoothDevice device = null;
                boolean preferBle = "ble".equalsIgnoreCase(reqMode);

                if (reqAddress != null && !reqAddress.isEmpty()) {
                    device = adapter.getRemoteDevice(reqAddress);
                    synchronized (discoveredBle) {
                        if (discoveredBle.containsKey(reqAddress)) preferBle = true;
                    }
                } else {
                    // Prefer paired OBD device first
                    Set<BluetoothDevice> bonded = adapter.getBondedDevices();
                    if (bonded != null) {
                        for (BluetoothDevice d : bonded) {
                            if (isObdName(safeName(d))) {
                                device = d;
                                break;
                            }
                        }
                    }
                    // Otherwise pick discovered BLE OBD device
                    if (device == null) {
                        synchronized (discoveredBle) {
                            if (!discoveredBle.isEmpty()) {
                                String firstBleAddr = discoveredBle.keySet().iterator().next();
                                device = adapter.getRemoteDevice(firstBleAddr);
                                preferBle = true;
                            }
                        }
                    }
                }

                if (device == null) {
                    call.reject("لم يتم العثور على قطعة OBD-II بالبلوتوث — اضغط 'بحث عن قطع البلوتوث' أو أقرن قطعة OBDII/ELM327 في إعدادات البلوتوث بالهاتف أولاً (الرمز 1234 أو 0000)");
                    return;
                }

                if (device.getType() == BluetoothDevice.DEVICE_TYPE_LE) {
                    preferBle = true;
                }

                adapter.cancelDiscovery();
                String devName = safeName(device);
                Log.d(TAG, "Connecting BT to " + devName + " (" + device.getAddress() + ", preferBle=" + preferBle + ")");

                if (preferBle) {
                    if (connectBleGattSync(device)) {
                        resolveConnected(call, devName, device.getAddress(), "ble");
                        return;
                    }
                    // Fallback to Classic SPP if BLE GATT failed on dual-mode chip
                    Log.w(TAG, "BLE GATT failed on " + devName + ", trying Classic SPP fallback...");
                }

                try {
                    BluetoothSocket connectedSocket = openRfcommWithFallback(device);
                    socket = connectedSocket;
                    in = connectedSocket.getInputStream();
                    out = connectedSocket.getOutputStream();
                    usingBle = false;
                    connected = true;
                    activeName = devName;
                    activeAddress = device.getAddress();
                    resolveConnected(call, activeName, activeAddress, "classic");
                    return;
                } catch (IOException sppErr) {
                    // If Classic SPP failed and we haven't tried BLE GATT yet, try BLE GATT automatically!
                    if (!preferBle) {
                        Log.w(TAG, "Classic SPP failed (" + sppErr.getMessage() + "), trying Native BLE GATT fallback...");
                        if (connectBleGattSync(device)) {
                            resolveConnected(call, devName, device.getAddress(), "ble");
                            return;
                        }
                    }
                    throw sppErr;
                }
            } catch (Exception e) {
                disconnectInternal();
                Log.e(TAG, "BT connect failed: " + e.getMessage());
                call.reject("فشل اتصال البلوتوث بالقطعة (" + e.getMessage() + ") — تأكد أن القطعة مركبة في منفذ OBD بالسيارة وأنها غير متصلة بتطبيق آخر");
            }
        });
    }

    private void resolveConnected(PluginCall call, String name, String addr, String mode) {
        JSObject ret = new JSObject();
        ret.put("connected", true);
        ret.put("name", name);
        ret.put("address", addr);
        ret.put("mode", mode);
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    private boolean connectBleGattSync(BluetoothDevice device) {
        final CountDownLatch readyLatch = new CountDownLatch(1);
        final boolean[] okFlag = new boolean[1];

        BluetoothGattCallback gattCb = new BluetoothGattCallback() {
            @Override
            public void onConnectionStateChange(BluetoothGatt gatt, int status, int newState) {
                if (status == BluetoothGatt.GATT_SUCCESS && newState == BluetoothProfile.STATE_CONNECTED) {
                    Log.d(TAG, "BLE GATT connected, discovering services...");
                    gatt.discoverServices();
                } else {
                    connected = false;
                    readyLatch.countDown();
                }
            }

            @Override
            public void onServicesDiscovered(BluetoothGatt gatt, int status) {
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    readyLatch.countDown();
                    return;
                }
                BluetoothGattCharacteristic wChar = null;
                BluetoothGattCharacteristic nChar = null;

                for (BluetoothGattService svc : gatt.getServices()) {
                    for (BluetoothGattCharacteristic ch : svc.getCharacteristics()) {
                        UUID cu = ch.getUuid();
                        int props = ch.getProperties();
                        if (BLE_WRITE_UUIDS.contains(cu) && ((props & BluetoothGattCharacteristic.PROPERTY_WRITE) != 0 || (props & BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0)) {
                            wChar = ch;
                        }
                        if (BLE_NOTIFY_UUIDS.contains(cu) && ((props & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0 || (props & BluetoothGattCharacteristic.PROPERTY_INDICATE) != 0)) {
                            nChar = ch;
                        }
                    }
                    if (wChar != null && nChar != null) break;
                }

                // Generic fallback inside known ELM327 service UUIDs if vendor uses custom char UUID
                if (wChar == null || nChar == null) {
                    for (BluetoothGattService svc : gatt.getServices()) {
                        if (!BLE_SERVICE_UUIDS.contains(svc.getUuid())) continue;
                        for (BluetoothGattCharacteristic ch : svc.getCharacteristics()) {
                            int props = ch.getProperties();
                            if (wChar == null && ((props & BluetoothGattCharacteristic.PROPERTY_WRITE) != 0 || (props & BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0)) wChar = ch;
                            if (nChar == null && ((props & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0 || (props & BluetoothGattCharacteristic.PROPERTY_INDICATE) != 0)) nChar = ch;
                        }
                    }
                }

                if (wChar != null && nChar != null) {
                    bleWriteChar = wChar;
                    bleNotifyChar = nChar;
                    gatt.setCharacteristicNotification(nChar, true);
                    BluetoothGattDescriptor cccd = nChar.getDescriptor(CCCD_UUID);
                    if (cccd != null) {
                        byte[] val = ((nChar.getProperties() & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0)
                            ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                            : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            gatt.writeDescriptor(cccd, val);
                        } else {
                            cccd.setValue(val);
                            gatt.writeDescriptor(cccd);
                        }
                    } else {
                        okFlag[0] = true;
                        readyLatch.countDown();
                    }
                } else {
                    Log.w(TAG, "No compatible ELM327 BLE GATT characteristics found");
                    readyLatch.countDown();
                }
            }

            @Override
            public void onDescriptorWrite(BluetoothGatt gatt, BluetoothGattDescriptor descriptor, int status) {
                okFlag[0] = (status == BluetoothGatt.GATT_SUCCESS || bleWriteChar != null);
                readyLatch.countDown();
            }

            @Override
            public void onCharacteristicChanged(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic, byte[] value) {
                handleBleIncoming(value);
            }

            @SuppressWarnings("deprecation")
            @Override
            public void onCharacteristicChanged(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic) {
                handleBleIncoming(characteristic.getValue());
            }

            @Override
            public void onReadRemoteRssi(BluetoothGatt gatt, int rssi, int status) {
                if (status == BluetoothGatt.GATT_SUCCESS) {
                    lastBleRssi = rssi;
                }
                if (bleRssiLatch != null) bleRssiLatch.countDown();
            }
        };

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                bleGatt = device.connectGatt(getContext(), false, gattCb, BluetoothDevice.TRANSPORT_LE);
            } else {
                bleGatt = device.connectGatt(getContext(), false, gattCb);
            }
            readyLatch.await(9, TimeUnit.SECONDS);
            if (okFlag[0] && bleWriteChar != null && bleNotifyChar != null) {
                usingBle = true;
                connected = true;
                activeName = safeName(device);
                activeAddress = device.getAddress();
                return true;
            }
        } catch (Exception e) {
            Log.w(TAG, "connectBleGattSync error: " + e.getMessage());
        }
        closeBleInternal();
        return false;
    }

    private void handleBleIncoming(byte[] bytes) {
        if (bytes == null || bytes.length == 0) return;
        String chunk = new String(bytes, StandardCharsets.US_ASCII).replace("\0", "");
        synchronized (bleRxLock) {
            bleRxBuf.append(chunk);
            if (chunk.indexOf('>') >= 0 && blePromptLatch != null) {
                blePromptLatch.countDown();
            }
        }
    }

    @SuppressLint("MissingPermission")
    private BluetoothSocket openRfcommWithFallback(BluetoothDevice device) throws IOException {
        IOException lastError = null;

        // 1. Insecure SPP (most ELM327 v1.5 / v2.1 adapters)
        BluetoothSocket s1 = null;
        try {
            s1 = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
            s1.connect();
            return s1;
        } catch (IOException e) {
            lastError = e;
            try { if (s1 != null) s1.close(); } catch (Exception ignored) {}
            Log.w(TAG, "Insecure SPP failed: " + e.getMessage());
        }

        // 2. Standard secure SPP
        BluetoothSocket s2 = null;
        try {
            s2 = device.createRfcommSocketToServiceRecord(SPP_UUID);
            s2.connect();
            return s2;
        } catch (IOException e) {
            lastError = e;
            try { if (s2 != null) s2.close(); } catch (Exception ignored) {}
            Log.w(TAG, "Secure SPP failed: " + e.getMessage());
        }

        // 3. Channel 1 & Channel 2 reflection fallback for ELM327 clones
        for (int ch = 1; ch <= 2; ch++) {
            BluetoothSocket sRef = null;
            try {
                Method m = device.getClass().getMethod("createRfcommSocket", int.class);
                sRef = (BluetoothSocket) m.invoke(device, ch);
                if (sRef != null) {
                    sRef.connect();
                    return sRef;
                }
            } catch (Exception e) {
                try { if (sRef != null) sRef.close(); } catch (Exception ignored) {}
                if (e instanceof IOException) lastError = (IOException) e;
                else lastError = new IOException(e.getMessage(), e);
            }
        }

        throw lastError != null ? lastError : new IOException("Unable to open RFCOMM socket");
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void send(PluginCall call) {
        final String command = call.getString("command", "");
        final int timeout = Math.max(1000, Math.min(call.getInt("timeout", DEFAULT_TIMEOUT_MS), 30000));
        if (!connected) {
            call.reject("Not connected");
            return;
        }

        executor.execute(() -> {
            long start = System.currentTimeMillis();
            try {
                if (usingBle) {
                    if (bleGatt == null || bleWriteChar == null) {
                        call.reject("BLE not connected");
                        return;
                    }
                    CountDownLatch latch = new CountDownLatch(1);
                    synchronized (bleRxLock) {
                        bleRxBuf.setLength(0);
                        blePromptLatch = latch;
                    }

                    byte[] payload = (command + "\r").getBytes(StandardCharsets.US_ASCII);
                    int writeType = ((bleWriteChar.getProperties() & BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0)
                        ? BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
                        : BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT;

                    for (int offset = 0; offset < payload.length; offset += 20) {
                        int len = Math.min(20, payload.length - offset);
                        byte[] chunk = Arrays.copyOfRange(payload, offset, offset + len);
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            bleGatt.writeCharacteristic(bleWriteChar, chunk, writeType);
                        } else {
                            bleWriteChar.setWriteType(writeType);
                            bleWriteChar.setValue(chunk);
                            bleGatt.writeCharacteristic(bleWriteChar);
                        }
                        if (offset + 20 < payload.length) Thread.sleep(25);
                    }

                    boolean got = latch.await(timeout, TimeUnit.MILLISECONDS);
                    String raw;
                    synchronized (bleRxLock) {
                        blePromptLatch = null;
                        raw = bleRxBuf.toString();
                        bleRxBuf.setLength(0);
                    }
                    int pIdx = raw.indexOf('>');
                    String clean = (pIdx >= 0 ? raw.substring(0, pIdx) : raw).trim();
                    JSObject ret = new JSObject();
                    ret.put("response", clean);
                    ret.put("timeout", !got);
                    ret.put("latencyMs", System.currentTimeMillis() - start);
                    call.resolve(ret);
                    return;
                }

                if (out == null || in == null) {
                    call.reject("Not connected");
                    return;
                }
                ELM327Plugin.drainInput(in);
                out.write((command + "\r").getBytes(StandardCharsets.US_ASCII));
                out.flush();

                boolean[] timedOut = new boolean[1];
                String clean = ELM327Plugin.readUntilPrompt(in, timeout, timedOut);

                JSObject ret = new JSObject();
                ret.put("response", clean);
                ret.put("timeout", timedOut[0]);
                ret.put("latencyMs", System.currentTimeMillis() - start);
                call.resolve(ret);
            } catch (Exception e) {
                disconnectInternal();
                call.reject("Send failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        executor.execute(() -> {
            disconnectInternal();
            call.resolve();
        });
    }

    @PluginMethod
    public void isConnected(PluginCall call) {
        JSObject ret = new JSObject();
        boolean ok = connected && (usingBle ? (bleGatt != null && bleWriteChar != null) : (socket != null && socket.isConnected()));
        ret.put("connected", ok);
        ret.put("name", activeName);
        ret.put("address", activeAddress);
        ret.put("mode", usingBle ? "ble" : "classic");
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void getSignalStrength(PluginCall call) {
        executor.execute(() -> {
            if (connected && usingBle && bleGatt != null) {
                try {
                    CountDownLatch latch = new CountDownLatch(1);
                    bleRssiLatch = latch;
                    boolean started = bleGatt.readRemoteRssi();
                    if (started) {
                        latch.await(1200, TimeUnit.MILLISECONDS);
                    }
                    bleRssiLatch = null;
                    JSObject ret = new JSObject();
                    ret.put("supported", true);
                    ret.put("rssi", lastBleRssi);
                    ret.put("transport", "ble");
                    ret.put("connected", true);
                    call.resolve(ret);
                    return;
                } catch (Exception e) {
                    bleRssiLatch = null;
                    Log.w(TAG, "readRemoteRssi error: " + e.getMessage());
                }
            }
            JSObject ret = new JSObject();
            ret.put("supported", false);
            ret.put("rssi", -60);
            ret.put("transport", usingBle ? "ble" : "classic");
            ret.put("connected", connected);
            call.resolve(ret);
        });
    }

    private boolean ensureAdapter(PluginCall call) {
        BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        adapter = bm != null ? bm.getAdapter() : null;
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device");
            return false;
        }
        if (!adapter.isEnabled()) {
            call.reject("البلوتوث مغلق في الهاتف — قم بتفعيله أولاً");
            return false;
        }
        return true;
    }

    private boolean hasRuntimePermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return isPermGranted(Manifest.permission.BLUETOOTH_SCAN)
                    && isPermGranted(Manifest.permission.BLUETOOTH_CONNECT);
        }
        return true;
    }

    @SuppressLint("MissingPermission")
    private String safeName(BluetoothDevice d) {
        try {
            String n = d.getName();
            return n != null && !n.isEmpty() ? n : "Unknown";
        } catch (Exception e) {
            return "Unknown";
        }
    }

    private boolean isObdName(String name) {
        if (name == null) return false;
        String lower = name.toLowerCase();
        for (String hint : OBD_NAME_HINTS) {
            if (lower.contains(hint)) return true;
        }
        return false;
    }

    @SuppressLint("MissingPermission")
    private void closeBleInternal() {
        try {
            if (bleGatt != null) {
                bleGatt.disconnect();
                bleGatt.close();
            }
        } catch (Exception ignored) {}
        bleGatt = null;
        bleWriteChar = null;
        bleNotifyChar = null;
        usingBle = false;
    }

    private void disconnectInternal() {
        connected = false;
        activeName = "";
        activeAddress = "";
        closeBleInternal();
        try { if (in != null) in.close(); } catch (Exception ignored) { }
        try { if (out != null) out.close(); } catch (Exception ignored) { }
        try { if (socket != null) socket.close(); } catch (Exception ignored) { }
        in = null;
        out = null;
        socket = null;
    }
}
