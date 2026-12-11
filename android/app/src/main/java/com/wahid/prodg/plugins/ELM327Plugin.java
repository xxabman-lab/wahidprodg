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
 * WahidProDG - ELM327 WiFi (raw TCP) plugin for Android.
 *
 * Handles Android WiFi networks without Internet access (typical ELM327 hotspots):
 *  - Requests the WiFi transport without NET_CAPABILITY_INTERNET so Android keeps it active.
 *  - Binds only OBD TCP sockets to the WiFi Network (preserving 4G/5G for AI & online lookups).
 *  - Provides live WiFi diagnostics (phone IP, gateway, VPN state, binding state).
 *  - Supports fast parallel auto-discovery + ELM327 ATI verification + Android 10+ WifiNetworkSpecifier.
 *  - Uses raw ASCII InputStream/OutputStream with pre-drain and adaptive SEARCHING... extension.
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
        requestWifiNetwork();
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
     * Request/track any WiFi network even without Internet access so Android does not
     * tear down or ignore the ELM327 WiFi hotspot, and so we can bind TCP sockets to it.
     */
    private void requestWifiNetwork() {
        try {
            ConnectivityManager cm = getConnectivityManager();
            if (cm == null) return;

            NetworkRequest request = new NetworkRequest.Builder()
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
                public void onLost(Network network) {
                    if (network != null && network.equals(wifiNetwork)) {
                        wifiNetwork = null;
                    }
                    Log.d(TAG, "WiFi network lost: " + network);
                }
            };

            try {
                cm.requestNetwork(request, wifiCallback);
            } catch (SecurityException se) {
                Log.w(TAG, "requestNetwork restricted, falling back to registerNetworkCallback: " + se.getMessage());
                cm.registerNetworkCallback(request, wifiCallback);
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed to request WiFi network: " + e.getMessage());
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

    /** Find the active WiFi network synchronously (prefers explicit direct network or one with IPv4). */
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

        // DhcpInfo fallback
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
        Socket s = new Socket();
        boolean bound = false;
        if (n != null) {
            try {
                n.bindSocket(s);
                bound = true;
            } catch (Exception e) {
                Log.w(TAG, "bindSocket failed (" + e.getMessage() + "), trying Network.getSocketFactory()");
                try { s.close(); } catch (Exception ignored) { }
                try {
                    s = n.getSocketFactory().createSocket();
                    bound = true;
                } catch (Exception e2) {
                    Log.w(TAG, "Network.getSocketFactory failed: " + e2.getMessage());
                    s = new Socket();
                }
            }
        }
        return new SocketCreation(s, bound);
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
        ret.put("wifiConnected", wifiNet != null);
        ret.put("hasIpv4", phoneIp != null && !phoneIp.isEmpty());
        ret.put("phoneIp", phoneIp != null ? phoneIp : "");
        ret.put("gateway", gateway != null ? gateway : "");
        ret.put("vpnActive", isVpnActive());
        ret.put("socketConnected", isConnected);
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
            Socket s = null;
            try {
                disconnectInternal();

                ConnectivityManager cm = getConnectivityManager();
                Network wifiNet = findWifiNetwork();
                String phoneIp = getPhoneIpv4(cm, wifiNet);
                String gw = findWifiGateway(cm, wifiNet);

                Log.d(TAG, "Connecting to " + host + ":" + port + " (wifiNet=" + wifiNet + ", phoneIp=" + phoneIp + ", gw=" + gw + ")");

                SocketCreation sc = newBoundSocket(host);
                s = sc.socket;
                s.setTcpNoDelay(true);
                s.setKeepAlive(true);
                s.connect(new InetSocketAddress(host, port), connectTimeout);
                s.setSoTimeout(DEFAULT_TIMEOUT_MS);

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
                ret.put("wifiBound", sc.wifiBound);
                ret.put("phoneIp", phoneIp != null ? phoneIp : "");
                ret.put("gateway", gw != null ? gw : "");
                call.resolve(ret);
                Log.d(TAG, "Connected successfully to " + host + ":" + port + " (wifiBound=" + sc.wifiBound + ")");
            } catch (Exception e) {
                try { if (s != null) s.close(); } catch (Exception ignored) { }
                disconnectInternal();
                JSObject diag = buildWifiStatusObject();
                String reason;
                if (!diag.optBoolean("wifiConnected", false)) {
                    reason = "الهاتف غير متصل بشبكة WiFi الخاصة بالقطعة (اتصل بـ WiFi_OBDII أولاً)";
                } else if (!diag.optBoolean("hasIpv4", false)) {
                    reason = "شبكة WiFi متصلة لكن بدون عنوان IP (مشكلة DHCP: اضبط IP ثابت 192.168.0.11 والبوابة 192.168.0.10)";
                } else {
                    reason = "تعذر الاتصال بـ " + host + ":" + port + " (" + e.getMessage() + ")";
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
                // Drain any late/stale bytes from a previous timed-out command
                drainInput(in);

                out.write((command + "\r").getBytes(StandardCharsets.US_ASCII));
                out.flush();

                boolean[] timedOut = new boolean[1];
                String response = readUntilPrompt(in, timeout, timedOut);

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
     * Read raw ASCII bytes until the ELM327 '>' prompt or timeout.
     * Automatically extends deadline when 'SEARCHING' or 'BUS INIT' appears.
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
                        deadline = Math.max(deadline, start + Math.max(timeoutMs, 12000));
                    }
                }
            } else {
                Thread.sleep(10);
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
        ProbeResult(String host, int port, boolean verifiedElm) {
            this.host = host;
            this.port = port;
            this.verifiedElm = verifiedElm;
        }
    }

    private ProbeResult probeTarget(String ip, int port, int connectTimeoutMs) {
        Socket s = null;
        try {
            SocketCreation sc = newBoundSocket(ip);
            s = sc.socket;
            s.setTcpNoDelay(true);
            s.connect(new InetSocketAddress(ip, port), connectTimeoutMs);

            boolean verified = false;
            try {
                s.setSoTimeout(450);
                OutputStream pOut = s.getOutputStream();
                InputStream pIn = s.getInputStream();
                drainInput(pIn);
                pOut.write("ATI\r".getBytes(StandardCharsets.US_ASCII));
                pOut.flush();
                boolean[] to = new boolean[1];
                String resp = readUntilPrompt(pIn, 500, to).toUpperCase();
                if (resp.contains("ELM") || resp.contains("OBD") || resp.contains("STN") || resp.contains("OK") || !to[0]) {
                    verified = true;
                }
            } catch (Exception ignored) {
                // TCP port is open even if adapter was busy booting
            }
            return new ProbeResult(ip, port, verified);
        } catch (Exception ignored) {
            return null;
        } finally {
            try { if (s != null) s.close(); } catch (Exception ignored) { }
        }
    }

    @PluginMethod
    public void autoConnect(PluginCall call) {
        final String preferredHost = call.getString("preferredHost", null);
        final int preferredPort = call.getInt("preferredPort", 0);

        executor.execute(() -> {
            ConnectivityManager cm = getConnectivityManager();
            Network wifiNet = findWifiNetwork();
            String phoneIp = getPhoneIpv4(cm, wifiNet);
            if (phoneIp == null) phoneIp = getDhcpPhoneIpv4Fallback();
            String gw = findWifiGateway(cm, wifiNet);

            Set<String> hosts = new LinkedHashSet<>();
            if (preferredHost != null && !preferredHost.trim().isEmpty()) {
                hosts.add(preferredHost.trim());
            }
            if (gw != null && !gw.isEmpty()) {
                hosts.add(gw);
            }
            // Derive candidates on the phone's current WiFi /24 subnet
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
            hosts.add("192.168.0.10");   // Most ELM327/STN1110 WiFi adapters, Vgate, Konnwei
            hosts.add("192.168.4.1");    // ESP8266/ESP32 WiFi ELM327
            hosts.add("192.168.0.74");   // OBDLink MX WiFi
            hosts.add("192.168.1.10");
            hosts.add("192.168.0.1");
            hosts.add("192.168.1.1");
            hosts.add("10.10.100.254");  // USR-WIFI232 based adapters
            hosts.add("127.0.0.1");      // Local TCP OBD-II Simulator
            hosts.add("10.0.2.2");       // Android Emulator host TCP OBD-II Simulator
            hosts.add("192.168.10.10");
            hosts.add("192.168.2.1");

            List<Integer> ports = new ArrayList<>();
            if (preferredPort > 0) ports.add(preferredPort);
            int[] commonPorts = {35000, 23, 8888, 2000, 8899, 3000};
            for (int p : commonPorts) {
                if (!ports.contains(p)) ports.add(p);
            }

            // Fast path: probe preferred/gateway/192.168.0.10 on primary port first
            if (preferredHost != null && preferredPort > 0) {
                ProbeResult fast = probeTarget(preferredHost.trim(), preferredPort, 650);
                if (fast != null) {
                    resolveFound(call, fast, gw, phoneIp, wifiNet != null);
                    return;
                }
            }
            if (gw != null && !gw.isEmpty()) {
                ProbeResult gwFast = probeTarget(gw, 35000, 650);
                if (gwFast != null) {
                    resolveFound(call, gwFast, gw, phoneIp, wifiNet != null);
                    return;
                }
            }

            // Build remaining scan list and probe in parallel (takes ~1.2s total)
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
                    tasks.add(() -> probeTarget(c.host, c.port, 650));
                }
                List<Future<ProbeResult>> futures = scanPool.invokeAll(tasks, 5, TimeUnit.SECONDS);
                for (Future<ProbeResult> f : futures) {
                    if (!f.isDone() || f.isCancelled()) continue;
                    try {
                        ProbeResult r = f.get();
                        if (r != null) {
                            if (r.verifiedElm) {
                                resolveFound(call, r, gw, phoneIp, wifiNet != null);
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
                resolveFound(call, bestUnverified, gw, phoneIp, wifiNet != null);
                return;
            }

            JSObject ret = buildWifiStatusObject();
            ret.put("found", false);
            ret.put("wifi", wifiNet != null);
            call.resolve(ret);
        });
    }

    private void resolveFound(PluginCall call, ProbeResult r, String gw, String phoneIp, boolean wifi) {
        Log.d(TAG, "Found ELM327 candidate at " + r.host + ":" + r.port + " (verified=" + r.verifiedElm + ")");
        JSObject ret = new JSObject();
        ret.put("found", true);
        ret.put("host", r.host);
        ret.put("port", r.port);
        ret.put("verifiedElm", r.verifiedElm);
        ret.put("gateway", gw != null ? gw : "");
        ret.put("phoneIp", phoneIp != null ? phoneIp : "");
        ret.put("wifi", wifi);
        ret.put("hasIpv4", phoneIp != null && !phoneIp.isEmpty());
        call.resolve(ret);
    }
}
