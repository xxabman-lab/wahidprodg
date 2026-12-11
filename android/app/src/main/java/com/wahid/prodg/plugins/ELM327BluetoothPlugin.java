package com.wahid.prodg.plugins;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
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
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * WahidProDG - ELM327 Bluetooth (Classic SPP) plugin for Android.
 *
 * Talks to classic Bluetooth ELM327 adapters over RFCOMM SPP
 * (UUID 00001101-0000-1000-8000-00805F9B34FB).
 */
@CapacitorPlugin(
    name = "ELM327Bluetooth",
    permissions = {
        @Permission(alias = "scan", strings = { Manifest.permission.BLUETOOTH_SCAN }),
        @Permission(alias = "connect", strings = { Manifest.permission.BLUETOOTH_CONNECT })
    }
)
public class ELM327BluetoothPlugin extends Plugin {

    private static final String TAG = "ELM327BT";
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final String[] OBD_NAME_HINTS = {"obd", "elm", "vlink", "veepeak", "carista", "torque", "obdlink", "scanlink", "konnwei", "icar"};
    private static final int DEFAULT_TIMEOUT_MS = 5000;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private BluetoothSocket socket;
    private InputStream in;
    private OutputStream out;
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
        JSObject ret = buildPermissionStateObject();
        call.resolve(ret);
    }

    @Override
    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            call.resolve(buildPermissionStateObject());
            return;
        }
        if (hasRuntimePermissions()) {
            call.resolve(buildPermissionStateObject());
            return;
        }
        requestPermissionForAliases(new String[]{"scan", "connect"}, call, "bluetoothPermsCallback");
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
            ret.put("scan", PermissionState.GRANTED.toString());
            ret.put("connect", PermissionState.GRANTED.toString());
        }
        return ret;
    }

    private boolean isPermGranted(String perm) {
        return ContextCompat.checkSelfPermission(getContext(), perm) == PackageManager.PERMISSION_GRANTED;
    }

    /**
     * List paired Bluetooth devices, prioritizing known OBD adapter names.
     */
    @SuppressLint("MissingPermission")
    @PluginMethod
    public void listPairedDevices(PluginCall call) {
        if (!ensureAdapter(call)) return;
        if (!hasRuntimePermissions()) {
            call.reject("Bluetooth permissions not granted");
            return;
        }

        executor.execute(() -> {
            try {
                Set<BluetoothDevice> paired = adapter.getBondedDevices();
                JSArray devices = new JSArray();
                if (paired != null) {
                    for (BluetoothDevice d : paired) {
                        JSObject dev = new JSObject();
                        String name = safeName(d);
                        dev.put("name", name);
                        dev.put("address", d.getAddress());
                        dev.put("isOBD", isObdName(name));
                        devices.put(dev);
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
     * Connect to a paired adapter by MAC address (or auto-pick the best OBD-looking paired device).
     */
    @SuppressLint("MissingPermission")
    @PluginMethod
    public void connect(PluginCall call) {
        if (!ensureAdapter(call)) return;
        if (!hasRuntimePermissions()) {
            call.reject("Bluetooth permissions not granted");
            return;
        }

        String address = call.getString("address", null);
        executor.execute(() -> {
            try {
                disconnectInternal();

                BluetoothDevice device = null;
                if (address != null && !address.isEmpty()) {
                    device = adapter.getRemoteDevice(address);
                } else {
                    Set<BluetoothDevice> bonded = adapter.getBondedDevices();
                    if (bonded != null) {
                        for (BluetoothDevice d : bonded) {
                            if (isObdName(safeName(d))) {
                                device = d;
                                break;
                            }
                        }
                        if (device == null && !bonded.isEmpty()) {
                            device = bonded.iterator().next();
                        }
                    }
                }

                if (device == null) {
                    call.reject("No paired Bluetooth device found. Pair your ELM327 in Android Bluetooth settings first.");
                    return;
                }

                Log.d(TAG, "Connecting to " + safeName(device) + " (" + device.getAddress() + ")...");
                adapter.cancelDiscovery();

                BluetoothSocket connectedSocket = openRfcommWithFallback(device);
                socket = connectedSocket;
                in = connectedSocket.getInputStream();
                out = connectedSocket.getOutputStream();
                connected = true;
                activeName = safeName(device);
                activeAddress = device.getAddress();

                Log.d(TAG, "Bluetooth connected to " + activeName);
                JSObject ret = new JSObject();
                ret.put("connected", true);
                ret.put("name", activeName);
                ret.put("address", activeAddress);
                call.resolve(ret);
            } catch (Exception e) {
                disconnectInternal();
                Log.e(TAG, "BT connect failed: " + e.getMessage());
                call.reject("Bluetooth connection failed: " + e.getMessage());
            }
        });
    }

    @SuppressLint("MissingPermission")
    private BluetoothSocket openRfcommWithFallback(BluetoothDevice device) throws IOException {
        IOException lastError = null;

        // 1. Insecure SPP works with the vast majority of ELM327 v1.5/v2.1 adapters
        try {
            BluetoothSocket s = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
            s.connect();
            return s;
        } catch (IOException e) {
            lastError = e;
            Log.w(TAG, "Insecure SPP connect failed, trying secure SPP: " + e.getMessage());
        }

        // 2. Standard secure SPP
        try {
            BluetoothSocket s = device.createRfcommSocketToServiceRecord(SPP_UUID);
            s.connect();
            return s;
        } catch (IOException e) {
            lastError = e;
            Log.w(TAG, "Secure SPP connect failed, trying RFCOMM channel 1 reflection: " + e.getMessage());
        }

        // 3. Channel 1 reflection fallback for quirky Chinese ELM327 clones
        try {
            Method m = device.getClass().getMethod("createRfcommSocket", int.class);
            BluetoothSocket s = (BluetoothSocket) m.invoke(device, 1);
            if (s != null) {
                s.connect();
                return s;
            }
        } catch (Exception e) {
            if (e instanceof IOException) lastError = (IOException) e;
            else lastError = new IOException(e.getMessage(), e);
        }

        throw lastError != null ? lastError : new IOException("Unable to open RFCOMM socket");
    }

    @PluginMethod
    public void send(PluginCall call) {
        final String command = call.getString("command", "");
        final int timeout = Math.max(1000, Math.min(call.getInt("timeout", DEFAULT_TIMEOUT_MS), 30000));
        if (!connected || out == null || in == null) {
            call.reject("Not connected");
            return;
        }

        executor.execute(() -> {
            long start = System.currentTimeMillis();
            try {
                if (!connected || out == null || in == null) {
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
        ret.put("connected", connected && socket != null && socket.isConnected());
        ret.put("name", activeName);
        ret.put("address", activeAddress);
        call.resolve(ret);
    }

    private BluetoothAdapter adapter;

    private boolean ensureAdapter(PluginCall call) {
        BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        adapter = bm != null ? bm.getAdapter() : null;
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device");
            return false;
        }
        if (!adapter.isEnabled()) {
            call.reject("Bluetooth is disabled. Turn it on first.");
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
            return n != null ? n : "Unknown";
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

    private void disconnectInternal() {
        connected = false;
        activeName = "";
        activeAddress = "";
        try { if (in != null) in.close(); } catch (Exception ignored) { }
        try { if (out != null) out.close(); } catch (Exception ignored) { }
        try { if (socket != null) socket.close(); } catch (Exception ignored) { }
        in = null;
        out = null;
        socket = null;
    }
}
