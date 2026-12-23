package com.wahid.prodg.plugins;

import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.DhcpInfo;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.RouteInfo;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.net.wifi.WifiNetworkSpecifier;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * WahidProDG v8.1 - Hardened ELM327 WiFi (raw TCP) plugin for Android 8-15+.
 *
 * Critical hardware fixes for real OBD-II WiFi adapters (ELM327 / STN1110 / Vgate / Konnwei):
 *  1. Always registers passive registerNetworkCallback(TRANSPORT_WIFI) without requiring
 *     NET_CAPABILITY_INTERNET so Android 10-15 tracks WiFi_OBDII reliably even when 4G/5G is ON.
 *  2. Prefers Network.getSocketFactory().createSocket() -> falls back to bindSocket() ->
 *     falls back to temporary bindProcessToNetwork(wifiNet) when OEM kernels block LAN sockets.
 *  3. Keeps the verified autoConnect TCP socket OPEN (reused) instead of closing and reopening
 *     0ms later, which prevents single-client Chinese ELM327 WiFi chips from refusing connections.
 *  4. Uses SO_TIMEOUT blocking reads (instead of unreliable InputStream.available() polling)
 *     so TX/RX data always flows cleanly and adapter Green/Blue LEDs blink immediately.
 */
@CapacitorPlugin(name = "ELM327")
public class ELM327Plugin extends Plugin {
    private static final String TAG = "ELM327Plugin";
    private static final int DEFAULT_TIMEOUT_MS = 5000;
    private static final int MAX_TIMEOUT_MS = 30000;

    private Socket socket;
    private InputStream in;
    private OutputStream out;
    private volatile boolean isConnected = false;
    private volatile boolean processBoundForObd = false;
    private volatile String activeHost = null;
    private volatile int activePort = 0;
    private volatile Network wifiNetwork = null;
    private volatile Network directWifiNetwork = null;
    private ConnectivityManager.NetworkCallback wifiCallback;
    private ConnectivityManager.NetworkCallback directWifiCallback;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        super.load();
        registerWifiTracker();
    }

    @Override
    protected void handleOnDestroy() {
        disconnectInternal();
        releaseDirectWifiCallback();
        try {
            ConnectivityManager cm = getConnectivityManager();
            if (cm != null && wifiCallback != null) {
                cm.unregisterNetworkCallback(wifiCallback);
            }
        } catch (Exception ignored) {
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    private ConnectivityManager getConnectivityManager() {
        return (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
    }

    private WifiManager getWifiManager() {
        return (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    }

    /**
     * Passively tracks EVERY WiFi network (including hotspots with NO Internet like WiFi_OBDII)
     * across Android 8-15 without throwing IllegalArgumentException on API 31+.
     */
    private void registerWifiTracker() {
        try {
            ConnectivityManager cm = getConnectivityManager();
            if (cm == null) return;

            NetworkRequest monitorRequest = new NetworkRequest.Builder()
                    .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                    .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    .build();

            wifiCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    if (isValidWifiNetwork(cm, network)) {
                        wifiNetwork = network;
                        Log.d(TAG, "WiFi network available for OBD: " + network);
                    }
                }

                @Override
                public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
                    if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                            && !caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) {
                        wifiNetwork = network;
                    }
                }

                @Override
                public void onLinkPropertiesChanged(Network network, LinkProperties lp) {
                    if (isValidWifiNetwork(cm, network)) {
                        wifiNetwork = network;
                    }
                }

                @Override
                public void onLost(Network network) {
                    if (network != null && network.equals(wifiNetwork)) {
                        wifiNetwork = null;
                    }
                    Log.d(TAG, "WiFi network lost: " + network);
                }
            };

            // registerNetworkCallback NEVER fails on Android 12-15 even without Internet capability
            cm.registerNetworkCallback(monitorRequest, wifiCallback);
            Log.d(TAG, "Registered passive WiFi OBD network tracker");
        } catch (Exception e) {
            Log.e(TAG, "Failed to register WiFi tracker: " + e.getMessage());
        }
    }

    private void releaseDirectWifiCallback() {
        try {
            ConnectivityManager cm = getConnectivityManager();
            if (cm != null && directWifiCallback != null) {
                cm.unregisterNetworkCallback(directWifiCallback);
            }
        } catch (Exception ignored) {
        }
        directWifiCallback = null;
        directWifiNetwork = null;
    }

    private boolean isValidWifiNetwork(ConnectivityManager cm, Network n) {
        if (cm == null || n == null) return false;
        try {
            NetworkCapabilities caps = cm.getNetworkCapabilities(n);
            return caps != null
                    && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    && !caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN);
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private Network findWifiNetwork() {
        ConnectivityManager cm = getConnectivityManager();
        if (cm == null) return null;

        if (isValidWifiNetwork(cm, directWifiNetwork)) {
            return directWifiNetwork;
        }
        if (isValidWifiNetwork(cm, wifiNetwork) && getPhoneIpv4(cm, wifiNetwork) != null) {
            return wifiNetwork;
        }

        // Check active network first
        try {
            Network active = cm.getActiveNetwork();
            if (isValidWifiNetwork(cm, active) && getPhoneIpv4(cm, active) != null) {
                wifiNetwork = active;
                return active;
            }
        } catch (Exception ignored) {
        }

        Network fallback = null;
        try {
            for (Network n : cm.getAllNetworks()) {
                if (!isValidWifiNetwork(cm, n)) continue;
                if (getPhoneIpv4(cm, n) != null) {
                    wifiNetwork = n;
                    return n;
                }
                fallback = n;
            }
        } catch (Exception e) {
            Log.w(TAG, "findWifiNetwork: " + e.getMessage());
        }

        if (fallback != null) {
            wifiNetwork = fallback;
            return fallback;
        }
        return isValidWifiNetwork(cm, wifiNetwork) ? wifiNetwork : null;
    }

    private boolean isVpnActive() {
        try {
            ConnectivityManager cm = getConnectivityManager();
            if (cm == null) return false;
            Network active = cm.getActiveNetwork();
            if (active != null) {
                NetworkCapabilities caps = cm.getNetworkCapabilities(active);
                if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private String getPhoneIpv4(ConnectivityManager cm, Network n) {
        if (cm == null || n == null) return null;
        try {
            LinkProperties lp = cm.getLinkProperties(n);
            if (lp != null) {
                for (LinkAddress la : lp.getLinkAddresses()) {
                    InetAddress addr = la.getAddress();
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress() && !addr.isAnyLocalAddress()) {
                        return addr.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private String findWifiGateway(ConnectivityManager cm, Network n) {
        if (cm != null && n != null) {
            try {
                LinkProperties lp = cm.getLinkProperties(n);
                if (lp != null) {
                    for (RouteInfo r : lp.getRoutes()) {
                        InetAddress gw = r.getGateway();
                        if (gw instanceof Inet4Address && !gw.isAnyLocalAddress() && !gw.isLoopbackAddress()) {
                            return gw.getHostAddress();
                        }
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "findWifiGateway LinkProperties: " + e.getMessage());
            }
        }

        try {
            WifiManager wm = getWifiManager();
            if (wm != null) {
                @SuppressWarnings("deprecation")
                DhcpInfo dhcp = wm.getDhcpInfo();
                if (dhcp != null && dhcp.gateway != 0) {
                    return intToIpv4(dhcp.gateway);
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private String getDhcpPhoneIpv4Fallback() {
        try {
            WifiManager wm = getWifiManager();
            if (wm != null) {
                @SuppressWarnings("deprecation")
                DhcpInfo dhcp = wm.getDhcpInfo();
                if (dhcp != null && dhcp.ipAddress != 0) {
                    return intToIpv4(dhcp.ipAddress);
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private static String intToIpv4(int ip) {
        return (ip & 0xff) + "." + ((ip >> 8) & 0xff) + "." + ((ip >> 16) & 0xff) + "." + ((ip >> 24) & 0xff);
    }

    private static class SocketCreation {
        final Socket socket;
        final boolean wifiBound;
        SocketCreation(Socket socket, boolean wifiBound) {
            this.socket = socket;
            this.wifiBound = wifiBound;
        }
    }

    private static boolean isLoopbackOrEmulatorHost(String host) {
        if (host == null) return false;
        String h = host.trim().toLowerCase();
        return "127.0.0.1".equals(h) || "localhost".equals(h) || "10.0.2.2".equals(h);
    }

    private SocketCreation newBoundSocket(String targetHost) throws IOException {
        if (isLoopbackOrEmulatorHost(targetHost)) {
            return new SocketCreation(new Socket(), false);
        }
        Network n = findWifiNetwork();
        if (n != null) {
            // Method 1 (Best on Android 10-15): Network's dedicated SocketFactory
            try {
                Socket s = n.getSocketFactory().createSocket();
                return new SocketCreation(s, true);
            } catch (Exception e1) {
                Log.w(TAG, "Network.getSocketFactory failed (" + e1.getMessage() + "), trying bindSocket()");
            }
            // Method 2: Explicit bindSocket
            try {
                Socket s = new Socket();
                n.bindSocket(s);
                return new SocketCreation(s, true);
            } catch (Exception e2) {
                Log.w(TAG, "bindSocket failed: " + e2.getMessage());
            }
        }
        return new SocketCreation(new Socket(), false);
    }

    private Socket openTcpWithRetry(String host, int port, int connectTimeout, boolean[] boundOut) throws IOException {
        IOException lastErr = null;
        for (int attempt = 1; attempt <= 2; attempt++) {
            Socket s = null;
            try {
                SocketCreation sc = newBoundSocket(host);
                s = sc.socket;
                s.setTcpNoDelay(true);
                s.setKeepAlive(true);
                s.connect(new InetSocketAddress(host, port), connectTimeout);
                s.setSoTimeout(50);
                if (boundOut != null) boundOut[0] = sc.wifiBound;
                return s;
            } catch (IOException e) {
                lastErr = e;
                try { if (s != null) s.close(); } catch (Exception ignored) {}

                // On attempt 1 failure for private WiFi IP, try process-level WiFi binding fallback
                // (essential on certain Samsung/Xiaomi/Android 13-15 ROMs when 4G/5G stays active)
                if (attempt == 1 && !isLoopbackOrEmulatorHost(host)) {
                    Network n = findWifiNetwork();
                    ConnectivityManager cm = getConnectivityManager();
                    if (n != null && cm != null) {
                        try {
                            cm.bindProcessToNetwork(n);
                            processBoundForObd = true;
                            Log.w(TAG, "Applied temporary bindProcessToNetwork(wifi) fallback for OBD LAN");
                        } catch (Exception ignored) {}
                    }
                    try { Thread.sleep(450); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
                }
            }
        }
        throw lastErr != null ? lastErr : new IOException("TCP connect failed");
    }

    private JSObject buildWifiStatusObject() {
        ConnectivityManager cm = getConnectivityManager();
        Network wifiNet = findWifiNetwork();
        String phoneIp = getPhoneIpv4(cm, wifiNet);
        if (phoneIp == null) phoneIp = getDhcpPhoneIpv4Fallback();
        String gateway = findWifiGateway(cm, wifiNet);

        boolean wifiEnabled = false;
        try {
            WifiManager wm = getWifiManager();
            wifiEnabled = wm != null && wm.isWifiEnabled();
        } catch (Exception ignored) {
        }

        JSObject ret = new JSObject();
        ret.put("wifiEnabled", wifiEnabled);
        ret.put("wifiConnected", wifiNet != null || (phoneIp != null && !phoneIp.isEmpty()));
        ret.put("hasIpv4", phoneIp != null && !phoneIp.isEmpty());
        ret.put("phoneIp", phoneIp != null ? phoneIp : "");
        ret.put("gateway", gateway != null ? gateway : "");
        ret.put("vpnActive", isVpnActive());
        ret.put("socketConnected", isConnected && socket != null && !socket.isClosed());
        ret.put("host", activeHost != null ? activeHost : "");
        ret.put("port", activePort);
        return ret;
    }

    @PluginMethod
    public void getWifiStatus(PluginCall call) {
        executor.execute(() -> call.resolve(buildWifiStatusObject()));
    }

    @PluginMethod
    public void openWifiSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_WIFI_SETTINGS);
            if (getActivity() != null) {
                getActivity().startActivity(intent);
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not open WiFi settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void connectWifiDirect(PluginCall call) {
        String ssid = call.getString("ssid", "");
        String password = call.getString("password", "");
        if (ssid == null || ssid.trim().isEmpty()) {
            call.reject("SSID is required");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("Direct WiFi specifier requires Android 10+. Connect via WiFi settings.");
            return;
        }

        try {
            ConnectivityManager cm = getConnectivityManager();
            if (cm == null) {
                call.reject("ConnectivityManager unavailable");
                return;
            }
            releaseDirectWifiCallback();

            WifiNetworkSpecifier.Builder specBuilder = new WifiNetworkSpecifier.Builder()
                    .setSsid(ssid.trim());
            if (password != null && !password.isEmpty()) {
                specBuilder.setWpa2Passphrase(password);
            }

            NetworkRequest req = new NetworkRequest.Builder()
                    .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                    .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    .setNetworkSpecifier(specBuilder.build())
                    .build();

            final AtomicBoolean settled = new AtomicBoolean(false);
            directWifiCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    directWifiNetwork = network;
                    wifiNetwork = network;
                    if (settled.compareAndSet(false, true)) {
                        JSObject ret = buildWifiStatusObject();
                        ret.put("connected", true);
                        ret.put("ssid", ssid.trim());
                        call.resolve(ret);
                    }
                }

                @Override
                public void onUnavailable() {
                    directWifiNetwork = null;
                    if (settled.compareAndSet(false, true)) {
                        call.reject("User cancelled or WiFi network '" + ssid.trim() + "' unavailable");
                    }
                }

                @Override
                public void onLost(Network network) {
                    if (network != null && network.equals(directWifiNetwork)) {
                        directWifiNetwork = null;
                    }
                }
            };

            cm.requestNetwork(req, directWifiCallback, 25000);
        } catch (Exception e) {
            call.reject("Direct WiFi failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void connect(PluginCall call) {
        final String host = call.getString("host", "192.168.0.10");
        final int port = call.getInt("port", 35000);
        final int connectTimeout = Math.max(1500, Math.min(call.getInt("timeoutMs", 6000), 15000));

        executor.execute(() -> {
            // Reuse live socket if autoConnect already connected to the exact same host:port!
            if (isConnected && socket != null && !socket.isClosed() && socket.isConnected()
                    && host.equals(activeHost) && port == activePort && in != null && out != null) {
                ConnectivityManager cm = getConnectivityManager();
                Network wifiNet = findWifiNetwork();
                String phoneIp = getPhoneIpv4(cm, wifiNet);
                if (phoneIp == null) phoneIp = getDhcpPhoneIpv4Fallback();
                String gw = findWifiGateway(cm, wifiNet);
                JSObject ret = new JSObject();
                ret.put("connected", true);
                ret.put("reused", true);
                ret.put("host", host);
                ret.put("port", port);
                ret.put("wifiBound", true);
                ret.put("phoneIp", phoneIp != null ? phoneIp : "");
                ret.put("gateway", gw != null ? gw : "");
                call.resolve(ret);
                Log.d(TAG, "Reusing active ELM327 TCP socket for " + host + ":" + port);
                return;
            }

            Socket s = null;
            try {
                disconnectInternal();

                ConnectivityManager cm = getConnectivityManager();
                Network wifiNet = findWifiNetwork();
                String phoneIp = getPhoneIpv4(cm, wifiNet);
                if (phoneIp == null) phoneIp = getDhcpPhoneIpv4Fallback();
                String gw = findWifiGateway(cm, wifiNet);

                Log.d(TAG, "Connecting to " + host + ":" + port + " (wifiNet=" + wifiNet + ", phoneIp=" + phoneIp + ", gw=" + gw + ")");

                boolean[] boundOut = new boolean[1];
                s = openTcpWithRetry(host, port, connectTimeout, boundOut);

                socket = s;
                in = s.getInputStream();
                out = s.getOutputStream();
                isConnected = true;
                activeHost = host;
                activePort = port;

                JSObject ret = new JSObject();
                ret.put("connected", true);
                ret.put("host", host);
                ret.put("port", port);
                ret.put("wifiBound", boundOut[0] || processBoundForObd);
                ret.put("phoneIp", phoneIp != null ? phoneIp : "");
                ret.put("gateway", gw != null ? gw : "");
                call.resolve(ret);
                Log.d(TAG, "Connected successfully to " + host + ":" + port);
            } catch (Exception e) {
                try { if (s != null) s.close(); } catch (Exception ignored) { }
                disconnectInternal();
                JSObject diag = buildWifiStatusObject();
                String reason;
                if (!diag.optBoolean("wifiConnected", false)) {
                    reason = "الهاتف غير متصل بشبكة WiFi الخاصة بالقطعة (اتصل بشبكة WiFi_OBDII من إعدادات الهاتف وأوقف VPN أولاً)";
                } else if (!diag.optBoolean("hasIpv4", false)) {
                    reason = "شبكة WiFi متصلة لكن بدون IP (اضبط IP ثابت 192.168.0.11 والبوابة 192.168.0.10 في إعدادات شبكة WiFi_OBDII)";
                } else if (diag.optBoolean("vpnActive", false)) {
                    reason = "تطبيق VPN مفعّل ويحجب الاتصال بالقطعة — أوقف الـ VPN مؤقتاً ثم أعد المحاولة";
                } else {
                    reason = "تعذر فتح اتصال TCP مع القطعة " + host + ":" + port + " (" + e.getMessage() + ") — تأكد من نوع القطعة (WiFi أم Bluetooth) ومن إطفاء البيانات 4G مؤقتاً إذا استمر الحظر";
                }
                Log.e(TAG, "Connection failed: " + reason);
                call.reject(reason);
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
        ret.put("connected", isConnected && socket != null && !socket.isClosed() && socket.isConnected());
        ret.put("host", activeHost != null ? activeHost : "");
        ret.put("port", activePort);
        call.resolve(ret);
    }

    private void disconnectInternal() {
        isConnected = false;
        activeHost = null;
        activePort = 0;
        try { if (in != null) in.close(); } catch (Exception ignored) { }
        try { if (out != null) out.close(); } catch (Exception ignored) { }
        try { if (socket != null) socket.close(); } catch (Exception ignored) { }
        in = null;
        out = null;
        socket = null;
        if (processBoundForObd) {
            try {
                ConnectivityManager cm = getConnectivityManager();
                if (cm != null) cm.bindProcessToNetwork(null);
            } catch (Exception ignored) {}
            processBoundForObd = false;
        }
    }

    @PluginMethod
    public void send(PluginCall call) {
        final String command = call.getString("command", "");
        final int timeout = clampTimeout(call.getInt("timeout", DEFAULT_TIMEOUT_MS));
        if (!isConnected || in == null || out == null || socket == null || socket.isClosed()) {
            isConnected = false;
            call.reject("Not connected");
            return;
        }

        executor.execute(() -> {
            long start = System.currentTimeMillis();
            try {
                if (!isConnected || in == null || out == null || socket == null || socket.isClosed()) {
                    call.reject("Not connected");
                    return;
                }
                drainInput(in);

                out.write((command + "\r").getBytes(StandardCharsets.US_ASCII));
                out.flush();

                boolean[] timedOut = new boolean[1];
                String response = readUntilPromptBlocking(socket, in, timeout, timedOut);

                JSObject ret = new JSObject();
                ret.put("response", response);
                ret.put("timeout", timedOut[0]);
                ret.put("latencyMs", System.currentTimeMillis() - start);
                call.resolve(ret);
            } catch (Exception e) {
                disconnectInternal();
                call.reject("Send failed: " + e.getMessage());
            }
        });
    }

    private static int clampTimeout(Integer t) {
        if (t == null || t <= 0) return DEFAULT_TIMEOUT_MS;
        return Math.max(1000, Math.min(t, MAX_TIMEOUT_MS));
    }

    static void drainInput(InputStream in) throws IOException {
        byte[] buf = new byte[256];
        int guard = 0;
        while (in.available() > 0 && guard++ < 64) {
            int n = in.read(buf, 0, Math.min(buf.length, in.available()));
            if (n <= 0) break;
        }
    }

    /**
     * Blocking SO_TIMEOUT read loop for TCP sockets (never misses bytes even when available()==0).
     */
    static String readUntilPromptBlocking(Socket sock, InputStream in, int timeoutMs, boolean[] timedOut) throws IOException {
        StringBuilder sb = new StringBuilder();
        byte[] buf = new byte[512];
        long start = System.currentTimeMillis();
        long deadline = start + timeoutMs;
        boolean gotPrompt = false;
        boolean extendedForSearch = false;

        try { sock.setSoTimeout(50); } catch (Exception ignored) {}

        while (System.currentTimeMillis() < deadline) {
            try {
                int n = in.read(buf);
                if (n < 0) throw new IOException("Connection closed by adapter");
                if (n > 0) {
                    for (int i = 0; i < n; i++) {
                        char ch = (char) (buf[i] & 0xFF);
                        if (ch == 0) continue;
                        if (ch == '>') {
                            gotPrompt = true;
                            break;
                        }
                        sb.append(ch);
                    }
                    if (gotPrompt) break;

                    if (!extendedForSearch) {
                        String partial = sb.toString().toUpperCase();
                        if (partial.contains("SEARCHING") || partial.contains("BUS INIT")) {
                            extendedForSearch = true;
                            deadline = Math.max(deadline, start + Math.max(timeoutMs, 14000));
                        }
                    }
                }
            } catch (SocketTimeoutException ste) {
                // Normal poll slice; continue until '>' or deadline
            }
        }

        if (timedOut != null) timedOut[0] = !gotPrompt;
        return sb.toString().trim();
    }

    /**
     * Kept for Bluetooth Classic RFCOMM streams (which do not support Socket.setSoTimeout).
     */
    static String readUntilPrompt(InputStream in, int timeoutMs, boolean[] timedOut) throws IOException, InterruptedException {
        StringBuilder sb = new StringBuilder();
        byte[] buf = new byte[512];
        long start = System.currentTimeMillis();
        long deadline = start + timeoutMs;
        boolean gotPrompt = false;
        boolean extendedForSearch = false;

        while (System.currentTimeMillis() < deadline) {
            int avail = in.available();
            if (avail > 0) {
                int n = in.read(buf, 0, Math.min(buf.length, avail));
                if (n < 0) throw new IOException("Connection closed by adapter");
                for (int i = 0; i < n; i++) {
                    char ch = (char) (buf[i] & 0xFF);
                    if (ch == 0) continue;
                    if (ch == '>') {
                        gotPrompt = true;
                        break;
                    }
                    sb.append(ch);
                }
                if (gotPrompt) break;

                if (!extendedForSearch) {
                    String partial = sb.toString().toUpperCase();
                    if (partial.contains("SEARCHING") || partial.contains("BUS INIT")) {
                        extendedForSearch = true;
                        deadline = Math.max(deadline, start + Math.max(timeoutMs, 14000));
                    }
                }
            } else {
                Thread.sleep(2);
            }
        }

        if (timedOut != null) timedOut[0] = !gotPrompt;
        return sb.toString().trim();
    }

    private static class ProbeCandidate {
        final String host;
        final int port;
        ProbeCandidate(String host, int port) {
            this.host = host;
            this.port = port;
        }
    }

    private static class ProbeResult {
        final String host;
        final int port;
        final boolean verifiedElm;
        final Socket liveSocket; // Kept open when verified on fast-path so single-client ELM327 doesn't reject!
        ProbeResult(String host, int port, boolean verifiedElm, Socket liveSocket) {
            this.host = host;
            this.port = port;
            this.verifiedElm = verifiedElm;
            this.liveSocket = liveSocket;
        }
    }

    private ProbeResult probeTarget(String ip, int port, int connectTimeoutMs, boolean keepOpen) {
        Socket s = null;
        try {
            SocketCreation sc = newBoundSocket(ip);
            s = sc.socket;
            s.setTcpNoDelay(true);
            s.setKeepAlive(true);
            s.connect(new InetSocketAddress(ip, port), connectTimeoutMs);

            boolean verified = false;
            try {
                OutputStream pOut = s.getOutputStream();
                InputStream pIn = s.getInputStream();
                drainInput(pIn);
                pOut.write("ATI\r".getBytes(StandardCharsets.US_ASCII));
                pOut.flush();
                boolean[] to = new boolean[1];
                String resp = readUntilPromptBlocking(s, pIn, 650, to).toUpperCase();
                if (resp.contains("ELM") || resp.contains("OBD") || resp.contains("STN") || resp.contains("OK") || !to[0]) {
                    verified = true;
                }
            } catch (Exception ignored) {
            }
            if (keepOpen) {
                return new ProbeResult(ip, port, verified, s);
            }
            try { s.close(); } catch (Exception ignored) {}
            return new ProbeResult(ip, port, verified, null);
        } catch (Exception ignored) {
            try { if (s != null) s.close(); } catch (Exception ignored2) {}
            return null;
        }
    }

    @PluginMethod
    public void autoConnect(PluginCall call) {
        final String preferredHost = call.getString("preferredHost", null);
        final int preferredPort = call.getInt("preferredPort", 0);

        executor.execute(() -> {
            disconnectInternal();
            ConnectivityManager cm = getConnectivityManager();
            Network wifiNet = findWifiNetwork();
            String phoneIp = getPhoneIpv4(cm, wifiNet);
            if (phoneIp == null) phoneIp = getDhcpPhoneIpv4Fallback();
            String gw = findWifiGateway(cm, wifiNet);

            Set<String> hosts = new LinkedHashSet<>();
            if (preferredHost != null && !preferredHost.trim().isEmpty()) hosts.add(preferredHost.trim());
            if (gw != null && !gw.isEmpty()) hosts.add(gw);
            if (phoneIp != null && phoneIp.contains(".")) {
                String[] parts = phoneIp.split("\\.");
                if (parts.length == 4) {
                    String prefix = parts[0] + "." + parts[1] + "." + parts[2] + ".";
                    hosts.add(prefix + "10");
                    hosts.add(prefix + "1");
                    hosts.add(prefix + "74");
                    hosts.add(prefix + "254");
                }
            }
            hosts.add("192.168.0.10");
            hosts.add("192.168.4.1");
            hosts.add("192.168.0.74");
            hosts.add("192.168.1.10");
            hosts.add("192.168.0.1");
            hosts.add("192.168.1.1");
            hosts.add("10.10.100.254");
            hosts.add("127.0.0.1");
            hosts.add("10.0.2.2");

            List<Integer> ports = new ArrayList<>();
            if (preferredPort > 0) ports.add(preferredPort);
            int[] commonPorts = {35000, 23, 8888, 2000, 8899, 3000};
            for (int p : commonPorts) {
                if (!ports.contains(p)) ports.add(p);
            }

            // Fast path: probe primary target and KEEP SOCKET ALIVE so single-client ELM327 stays connected!
            if (preferredHost != null && preferredPort > 0) {
                ProbeResult fast = probeTarget(preferredHost.trim(), preferredPort, 900, true);
                if (fast != null) {
                    adoptLiveSocketAndResolve(call, fast, gw, phoneIp, wifiNet != null);
                    return;
                }
            }
            if (gw != null && !gw.isEmpty()) {
                ProbeResult gwFast = probeTarget(gw, 35000, 900, true);
                if (gwFast != null) {
                    adoptLiveSocketAndResolve(call, gwFast, gw, phoneIp, wifiNet != null);
                    return;
                }
            }

            List<ProbeCandidate> candidates = new ArrayList<>();
            for (String ip : hosts) {
                for (int port : ports) {
                    candidates.add(new ProbeCandidate(ip, port));
                }
            }

            ExecutorService scanPool = Executors.newFixedThreadPool(10);
            ProbeResult bestUnverified = null;
            try {
                List<Callable<ProbeResult>> tasks = new ArrayList<>();
                for (ProbeCandidate c : candidates) {
                    tasks.add(() -> probeTarget(c.host, c.port, 750, false));
                }
                List<Future<ProbeResult>> futures = scanPool.invokeAll(tasks, 5, TimeUnit.SECONDS);
                for (Future<ProbeResult> f : futures) {
                    if (!f.isDone() || f.isCancelled()) continue;
                    try {
                        ProbeResult r = f.get();
                        if (r != null) {
                            if (r.verifiedElm) {
                                // Wait 450ms for single-client WiFi module to release probe socket cleanly
                                Thread.sleep(450);
                                adoptLiveSocketAndResolve(call, r, gw, phoneIp, wifiNet != null);
                                return;
                            }
                            if (bestUnverified == null) bestUnverified = r;
                        }
                    } catch (Exception ignored) {
                    }
                }
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
            } finally {
                scanPool.shutdownNow();
            }

            if (bestUnverified != null) {
                try { Thread.sleep(450); } catch (InterruptedException ignored) {}
                adoptLiveSocketAndResolve(call, bestUnverified, gw, phoneIp, wifiNet != null);
                return;
            }

            JSObject ret = buildWifiStatusObject();
            ret.put("found", false);
            ret.put("wifi", wifiNet != null);
            call.resolve(ret);
        });
    }

    private void adoptLiveSocketAndResolve(PluginCall call, ProbeResult r, String gw, String phoneIp, boolean wifi) {
        boolean alreadyOpen = false;
        if (r.liveSocket != null && !r.liveSocket.isClosed() && r.liveSocket.isConnected()) {
            try {
                socket = r.liveSocket;
                in = r.liveSocket.getInputStream();
                out = r.liveSocket.getOutputStream();
                isConnected = true;
                activeHost = r.host;
                activePort = r.port;
                alreadyOpen = true;
            } catch (Exception e) {
                try { r.liveSocket.close(); } catch (Exception ignored) {}
            }
        }
        Log.d(TAG, "Found ELM327 at " + r.host + ":" + r.port + " (verified=" + r.verifiedElm + ", liveSocket=" + alreadyOpen + ")");
        JSObject ret = new JSObject();
        ret.put("found", true);
        ret.put("connected", alreadyOpen);
        ret.put("host", r.host);
        ret.put("port", r.port);
        ret.put("verifiedElm", r.verifiedElm);
        ret.put("gateway", gw != null ? gw : "");
        ret.put("phoneIp", phoneIp != null ? phoneIp : "");
        ret.put("wifi", wifi);
        ret.put("hasIpv4", phoneIp != null && !phoneIp.isEmpty());
        call.resolve(ret);
    }

    @PluginMethod
    public void getSignalStrength(PluginCall call) {
        executor.execute(() -> {
            int rssi = -127;
            try {
                WifiManager wm = getWifiManager();
                if (wm != null) {
                    @SuppressWarnings("deprecation")
                    WifiInfo wi = wm.getConnectionInfo();
                    if (wi != null) {
                        rssi = wi.getRssi();
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "getSignalStrength error: " + e.getMessage());
            }
            boolean valid = (rssi >= -100 && rssi <= -10);
            JSObject ret = new JSObject();
            ret.put("supported", valid);
            ret.put("rssi", valid ? rssi : -60);
            ret.put("transport", "wifi");
            ret.put("connected", isConnected && socket != null && !socket.isClosed());
            call.resolve(ret);
        });
    }
}
