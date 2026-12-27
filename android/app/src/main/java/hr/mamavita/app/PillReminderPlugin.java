package hr.mamavita.app;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "PillReminder",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class PillReminderPlugin extends Plugin {

    private boolean hasNotifPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return getPermissionState("notifications") == PermissionState.GRANTED;
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (hasNotifPermission()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("notifications", call, "notifPermsCallback");
    }

    @PermissionCallback
    private void notifPermsCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasNotifPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleAll(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        JSArray reminders = call.getArray("reminders", new JSArray());
        SharedPreferences prefs = ctx.getSharedPreferences(
            PillReminderReceiver.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        prefs.edit()
            .putString(PillReminderReceiver.KEY_SCHEDULE_JSON, reminders.toString())
            .apply();

        PillReminderReceiver.rescheduleAllFromPrefs(ctx);
        JSObject ret = new JSObject();
        ret.put("scheduled", reminders.length());
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            SharedPreferences prefs = ctx.getSharedPreferences(
                PillReminderReceiver.PREFS_NAME,
                Context.MODE_PRIVATE
            );
            prefs.edit().putString(PillReminderReceiver.KEY_SCHEDULE_JSON, "[]").apply();
            PillReminderReceiver.cancelAllAlarms(ctx);
        }
        call.resolve();
    }

    @PluginMethod
    public void sendTest(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        String title = call.getString("title", "💊 Probna obavijest");
        String body = call.getString("body", "Podsjetnici za tablete rade i kad je aplikacija zatvorena.");
        PillReminderReceiver.showNotification(ctx, 4199, title, body);
        call.resolve();
    }
}
