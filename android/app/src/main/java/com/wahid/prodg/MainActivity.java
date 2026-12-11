package com.wahid.prodg;

import android.os.Bundle;
import android.util.Log;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "WahidProDG";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // IMPORTANT (Capacitor 3+): custom plugins MUST be registered BEFORE
        // super.onCreate(), because BridgeActivity.onCreate() builds the bridge
        // and plugin registry inside super.onCreate() -> this.load().
        registerPlugin(AndroidBridge.class);
        registerPlugin(com.wahid.prodg.plugins.ELM327Plugin.class);
        registerPlugin(com.wahid.prodg.plugins.ELM327BluetoothPlugin.class);

        super.onCreate(savedInstanceState);

        // Process-wide bindProcessToNetwork() is intentionally NOT used here so
        // cellular Internet stays working for AI / cloud features while
        // ELM327Plugin binds its OBD TCP sockets directly to the WiFi Network.
        Log.d(TAG, "WahidProDG Started Successfully");
    }
}
