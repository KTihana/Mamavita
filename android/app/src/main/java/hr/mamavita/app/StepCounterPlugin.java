package hr.mamavita.app;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

@CapacitorPlugin(
    name = "StepCounter",
    permissions = {
        @Permission(
            alias = "activity",
            strings = { Manifest.permission.ACTIVITY_RECOGNITION }
        )
    }
)
public class StepCounterPlugin extends Plugin implements SensorEventListener {

    private static final String PREFS_NAME = "mamavita_step_counter_v1";
    private static final String KEY_DATE = "date";
    private static final String KEY_LAST_TOTAL = "last_sensor_total";
    private static final String KEY_TODAY_STEPS = "today_steps";

    private SensorManager sensorManager;
    private Sensor stepCounterSensor;
    private Sensor stepDetectorSensor;
    private boolean listenerRegistered = false;
    private PluginCall pendingSyncCall = null;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        Context ctx = getContext();
        if (ctx != null) {
            sensorManager = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
            if (sensorManager != null) {
                stepCounterSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
                stepDetectorSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR);
            }
        }
        if (hasActivityPermission() && (stepCounterSensor != null || stepDetectorSensor != null)) {
            startListening();
        }
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (hasActivityPermission() && (stepCounterSensor != null || stepDetectorSensor != null)) {
            startListening();
            if (sensorManager != null) {
                sensorManager.flush(this);
            }
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopListening();
        super.handleOnDestroy();
    }

    private boolean hasActivityPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return true;
        }
        return getPermissionState("activity") == PermissionState.GRANTED;
    }

    private String getTodayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private boolean bootedToday() {
        Calendar midnight = Calendar.getInstance();
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 0);
        midnight.set(Calendar.MILLISECOND, 0);
        long msSinceMidnight = System.currentTimeMillis() - midnight.getTimeInMillis();
        long uptimeMs = SystemClock.elapsedRealtime();
        return uptimeMs <= msSinceMidnight;
    }

    private SharedPreferences getPrefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private int getStoredTodaySteps() {
        SharedPreferences prefs = getPrefs();
        String savedDate = prefs.getString(KEY_DATE, "");
        if (!getTodayKey().equals(savedDate)) {
            return 0;
        }
        return prefs.getInt(KEY_TODAY_STEPS, 0);
    }

    private synchronized void startListening() {
        if (listenerRegistered || sensorManager == null) {
            return;
        }
        boolean any = false;
        if (stepCounterSensor != null) {
            // maxReportLatencyUs = 0 forces immediate delivery without batching delay
            any = sensorManager.registerListener(
                this,
                stepCounterSensor,
                SensorManager.SENSOR_DELAY_FASTEST,
                0
            ) || any;
        }
        if (stepDetectorSensor != null) {
            any = sensorManager.registerListener(
                this,
                stepDetectorSensor,
                SensorManager.SENSOR_DELAY_NORMAL,
                0
            ) || any;
        }
        listenerRegistered = any;
    }

    private synchronized void stopListening() {
        if (listenerRegistered && sensorManager != null) {
            sensorManager.unregisterListener(this);
            listenerRegistered = false;
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", stepCounterSensor != null || stepDetectorSensor != null);
        ret.put("permissionGranted", hasActivityPermission());
        ret.put("steps", getStoredTodaySteps());
        call.resolve(ret);
    }

    @PluginMethod
    public void syncSteps(PluginCall call) {
        if (stepCounterSensor == null && stepDetectorSensor == null) {
            JSObject ret = new JSObject();
            ret.put("available", false);
            ret.put("permissionGranted", false);
            ret.put("steps", 0);
            call.resolve(ret);
            return;
        }

        if (!hasActivityPermission()) {
            requestPermissionForAlias("activity", call, "activityPermsCallback");
            return;
        }

        performSync(call);
    }

    @PermissionCallback
    private void activityPermsCallback(PluginCall call) {
        if (!hasActivityPermission()) {
            JSObject ret = new JSObject();
            ret.put("available", true);
            ret.put("permissionGranted", false);
            ret.put("steps", getStoredTodaySteps());
            call.resolve(ret);
            return;
        }
        performSync(call);
    }

    private void performSync(PluginCall call) {
        stopListening();
        pendingSyncCall = call;
        startListening();
        if (sensorManager != null) {
            sensorManager.flush(this);
        }

        mainHandler.postDelayed(() -> {
            if (pendingSyncCall != null && pendingSyncCall == call) {
                pendingSyncCall = null;
                JSObject ret = new JSObject();
                ret.put("available", true);
                ret.put("permissionGranted", true);
                ret.put("steps", getStoredTodaySteps());
                call.resolve(ret);
            }
        }, 1800);
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.sensor == null) {
            return;
        }
        int type = event.sensor.getType();
        String today = getTodayKey();
        SharedPreferences prefs = getPrefs();
        String savedDate = prefs.getString(KEY_DATE, "");
        int lastTotal = prefs.getInt(KEY_LAST_TOTAL, -1);
        int todaySteps = today.equals(savedDate) ? prefs.getInt(KEY_TODAY_STEPS, 0) : 0;

        if (type == Sensor.TYPE_STEP_COUNTER) {
            int sensorTotal = Math.round(event.values[0]);

            if (!today.equals(savedDate)) {
                // New day: if phone booted today, all hardware steps belong to today!
                if (bootedToday()) {
                    todaySteps = sensorTotal;
                } else {
                    todaySteps = 0;
                }
                lastTotal = sensorTotal;
            } else if (lastTotal < 0) {
                if (bootedToday() && todaySteps == 0) {
                    todaySteps = sensorTotal;
                }
                lastTotal = sensorTotal;
            } else if (sensorTotal >= lastTotal) {
                int delta = sensorTotal - lastTotal;
                if (delta > 0) {
                    todaySteps += delta;
                    lastTotal = sensorTotal;
                }
            } else {
                // Device rebooted (hardware counter reset to 0)
                todaySteps += sensorTotal;
                lastTotal = sensorTotal;
            }

            prefs.edit()
                .putString(KEY_DATE, today)
                .putInt(KEY_LAST_TOTAL, lastTotal)
                .putInt(KEY_TODAY_STEPS, todaySteps)
                .apply();
        } else if (type == Sensor.TYPE_STEP_DETECTOR) {
            // Immediate live step increment when walking (only if no STEP_COUNTER is present)
            if (stepCounterSensor != null) {
                if (sensorManager != null) {
                    sensorManager.flush(this);
                }
                return;
            }
            todaySteps += 1;
            prefs.edit()
                .putString(KEY_DATE, today)
                .putInt(KEY_TODAY_STEPS, todaySteps)
                .apply();
        } else {
            return;
        }

        JSObject payload = new JSObject();
        payload.put("available", true);
        payload.put("permissionGranted", true);
        payload.put("steps", todaySteps);
        payload.put("date", today);

        if (pendingSyncCall != null) {
            PluginCall call = pendingSyncCall;
            pendingSyncCall = null;
            call.resolve(payload);
        }

        notifyListeners("stepsUpdated", payload);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // Not needed
    }
}
