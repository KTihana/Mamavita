package hr.mamavita.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "Backup")
public class BackupPlugin extends Plugin {

    private String pendingContent = null;

    @PluginMethod
    public void saveJson(PluginCall call) {
        String filename = call.getString("filename", "mamavita-backup.json");
        String content = call.getString("content", "");
        if (content == null || content.isEmpty()) {
            call.reject("Nema podataka za spremanje.");
            return;
        }
        pendingContent = content;

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, filename);

        try {
            startActivityForResult(call, intent, "handleSaveResult");
        } catch (Exception e) {
            pendingContent = null;
            call.reject("Nije moguće otvoriti spremanje datoteke.");
        }
    }

    @ActivityCallback
    private void handleSaveResult(PluginCall call, ActivityResult result) {
        String content = pendingContent;
        pendingContent = null;
        if (call == null) return;

        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject ret = new JSObject();
            ret.put("saved", false);
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Uri uri = result.getData().getData();
        try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) {
            if (os == null) {
                call.reject("Nije moguće upisati datoteku.");
                return;
            }
            os.write((content != null ? content : "").getBytes(StandardCharsets.UTF_8));
            os.flush();
            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("cancelled", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Greška pri spremanju sigurnosne kopije.");
        }
    }
}
