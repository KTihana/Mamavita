package hr.mamavita.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

public class PillReminderReceiver extends BroadcastReceiver {

    public static final String ACTION_PILL_REMINDER = "hr.mamavita.app.PILL_REMINDER";
    public static final String CHANNEL_ID = "mamavita_pills_channel";
    public static final String PREFS_NAME = "mamavita_pill_reminders_v1";
    public static final String KEY_SCHEDULE_JSON = "schedule_json";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();

        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            rescheduleAllFromPrefs(context);
            return;
        }

        if (ACTION_PILL_REMINDER.equals(action)) {
            String slot = intent.getStringExtra("slot");
            String title = intent.getStringExtra("title");
            String body = intent.getStringExtra("body");
            int reqCode = intent.getIntExtra("reqCode", 1001);

            if (title != null && !title.isEmpty()) {
                showNotification(context, reqCode, title, body != null ? body : "");
            }

            // Reschedule all reminders for the next day
            rescheduleAllFromPrefs(context);
        }
    }

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Podsjetnici za tablete",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Dnevni podsjetnici za uzimanje tableta i suplemenata");
            channel.enableVibration(true);
            nm.createNotificationChannel(channel);
        }
    }

    public static void showNotification(Context context, int id, String title, String body) {
        ensureChannel(context);
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPending = PendingIntent.getActivity(
            context,
            id,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(contentPending);

        try {
            nm.notify(id, builder.build());
        } catch (SecurityException ignored) {
            // Notification permission revoked by user
        }
    }

    public static int requestCodeForSlot(String slot) {
        if ("jutro".equals(slot)) return 4101;
        if ("podne".equals(slot)) return 4102;
        if ("vecer".equals(slot)) return 4103;
        if ("spavanje".equals(slot)) return 4104;
        return 4109;
    }

    public static void cancelAllAlarms(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        String[] slots = new String[] { "jutro", "podne", "vecer", "spavanje" };
        for (String slot : slots) {
            int reqCode = requestCodeForSlot(slot);
            Intent i = new Intent(context, PillReminderReceiver.class);
            i.setAction(ACTION_PILL_REMINDER);
            PendingIntent pi = PendingIntent.getBroadcast(
                context,
                reqCode,
                i,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        }
    }

    public static void rescheduleAllFromPrefs(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_SCHEDULE_JSON, "[]");
        cancelAllAlarms(context);

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        try {
            JSONArray arr = new JSONArray(raw);
            for (int idx = 0; idx < arr.length(); idx++) {
                JSONObject item = arr.getJSONObject(idx);
                String slot = item.optString("slot", "");
                int hour = item.optInt("hour", -1);
                int minute = item.optInt("minute", 0);
                String title = item.optString("title", "");
                String body = item.optString("body", "");
                if (slot.isEmpty() || hour < 0 || hour > 23 || title.isEmpty()) continue;

                Calendar cal = Calendar.getInstance();
                cal.set(Calendar.HOUR_OF_DAY, hour);
                cal.set(Calendar.MINUTE, Math.max(0, Math.min(59, minute)));
                cal.set(Calendar.SECOND, 0);
                cal.set(Calendar.MILLISECOND, 0);

                // If time already passed today (or within next 30s), schedule for tomorrow
                if (cal.getTimeInMillis() <= System.currentTimeMillis() + 30_000L) {
                    cal.add(Calendar.DAY_OF_YEAR, 1);
                }

                int reqCode = requestCodeForSlot(slot);
                Intent i = new Intent(context, PillReminderReceiver.class);
                i.setAction(ACTION_PILL_REMINDER);
                i.putExtra("slot", slot);
                i.putExtra("title", title);
                i.putExtra("body", body);
                i.putExtra("reqCode", reqCode);

                PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    reqCode,
                    i,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), pi);
                }
            }
        } catch (Exception ignored) {
            // Invalid JSON
        }
    }
}
