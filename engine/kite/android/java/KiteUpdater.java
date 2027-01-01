package org.chromium.chrome.browser.kite;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageInstaller.SessionParams;
import android.os.Build;

import org.chromium.base.ContextUtils;
import org.chromium.base.IntentUtils;
import org.chromium.base.PackageUtils;
import org.chromium.base.task.PostTask;
import org.chromium.base.task.TaskTraits;
import org.chromium.build.annotations.NullMarked;
import org.chromium.chrome.R;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

@NullMarked
public class KiteUpdater {
    private static final int COPY_BYTES = 1 << 16;
    private static final String DONE = "kite_updated";

    private static boolean sListening;

    private KiteUpdater() {}

    static boolean wasUpdated() {
        PackageInfo app = PackageUtils.getApplicationPackageInfo(0);
        return app.lastUpdateTime > app.firstInstallTime;
    }

    public static void sayDone(Context context) {
        NotificationManager notices = context.getSystemService(NotificationManager.class);
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (notices == null || open == null || !notices.areNotificationsEnabled()) return;
        notices.createNotificationChannel(
                new NotificationChannel(
                        DONE,
                        context.getString(R.string.kite_updated_channel),
                        NotificationManager.IMPORTANCE_DEFAULT));
        notices.notify(
                DONE,
                0,
                new Notification.Builder(context, DONE)
                        .setSmallIcon(R.drawable.kite_update)
                        .setContentTitle(context.getString(R.string.kite_updated))
                        .setContentText(context.getString(R.string.kite_updated_note))
                        .setContentIntent(
                                PendingIntent.getActivity(
                                        context,
                                        0,
                                        open,
                                        PendingIntent.FLAG_UPDATE_CURRENT
                                                | PendingIntent.FLAG_IMMUTABLE))
                        .setAutoCancel(true)
                        .build());
    }

    static void install(String path) {
        listen();
        PostTask.postTask(
                TaskTraits.USER_BLOCKING_MAY_BLOCK,
                () -> {
                    if (!handOver(new File(path))) {
                        PostTask.postTask(
                                TaskTraits.UI_DEFAULT, () -> KiteBridge.onInstallEnded(false));
                    }
                });
    }

    private static String answerAction(Context context) {
        return context.getPackageName() + ".UPDATE_ANSWER";
    }

    private static void listen() {
        if (sListening) return;
        sListening = true;
        Context context = ContextUtils.getApplicationContext();
        ContextUtils.registerNonExportedBroadcastReceiver(
                context,
                new BroadcastReceiver() {
                    @Override
                    public void onReceive(Context receiving, Intent answer) {
                        onAnswer(answer);
                    }
                },
                new IntentFilter(answerAction(context)));
    }

    private static boolean handOver(File file) {
        Context context = ContextUtils.getApplicationContext();
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        SessionParams wishes = new SessionParams(SessionParams.MODE_FULL_INSTALL);
        wishes.setAppPackageName(context.getPackageName());
        wishes.setSize(file.length());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            wishes.setRequireUserAction(SessionParams.USER_ACTION_NOT_REQUIRED);
        }
        try {
            int id = installer.createSession(wishes);
            try (PackageInstaller.Session session = installer.openSession(id)) {
                copy(file, session);
                session.commit(answerTo(context, id).getIntentSender());
                return true;
            } catch (IOException | RuntimeException problem) {
                installer.abandonSession(id);
                return false;
            }
        } catch (IOException | RuntimeException problem) {
            return false;
        }
    }

    private static void copy(File file, PackageInstaller.Session session) throws IOException {
        try (InputStream from = new FileInputStream(file);
                OutputStream to = session.openWrite("kite", 0, file.length())) {
            byte[] part = new byte[COPY_BYTES];
            for (int count = from.read(part); count > 0; count = from.read(part)) {
                to.write(part, 0, count);
            }
            session.fsync(to);
        }
    }

    private static PendingIntent answerTo(Context context, int id) {
        Intent answer = new Intent(answerAction(context)).setPackage(context.getPackageName());
        int flags =
                PendingIntent.FLAG_UPDATE_CURRENT
                        | IntentUtils.getPendingIntentMutabilityFlag(/* mutable= */ true);
        return PendingIntent.getBroadcast(context, id, answer, flags);
    }

    private static void onAnswer(Intent answer) {
        int status =
                IntentUtils.safeGetIntExtra(
                        answer, PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status != PackageInstaller.STATUS_PENDING_USER_ACTION) {
            KiteBridge.onInstallEnded(status == PackageInstaller.STATUS_SUCCESS);
            return;
        }
        Intent question = IntentUtils.safeGetParcelableExtra(answer, Intent.EXTRA_INTENT);
        if (question == null) {
            KiteBridge.onInstallEnded(false);
            return;
        }
        question.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (!IntentUtils.safeStartActivity(ContextUtils.getApplicationContext(), question)) {
            KiteBridge.onInstallEnded(false);
        }
    }
}
