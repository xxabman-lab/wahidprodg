package com.wahid.prodg;

import android.content.Intent;
import android.os.Build;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AndroidBridge")
public class AndroidBridge extends Plugin {

    private static final String TAG = "AndroidBridge";

    @PluginMethod()
    public void startOBDService(PluginCall call) {
        try {
            Intent serviceIntent = new Intent(getContext(), OBDService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(serviceIntent);
            } else {
                getContext().startService(serviceIntent);
            }
            Log.d(TAG, "🚀 OBD Service Started");

            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "Error starting service: " + e.getMessage());
            call.reject("Failed to start service", e);
        }
    }

    @PluginMethod()
    public void stopOBDService(PluginCall call) {
        try {
            Intent serviceIntent = new Intent(getContext(), OBDService.class);
            getContext().stopService(serviceIntent);
            Log.d(TAG, "⚠️ OBD Service Stopped");

            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "Error stopping service: " + e.getMessage());
            call.reject("Failed to stop service", e);
        }
    }
}
