package cr.higea.patient;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.AlarmClock;
import android.provider.CalendarContract;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int PERMISSION_REQUEST_CODE = 2026;
    private SpeechRecognizer speechRecognizer;
    private boolean bridgeRegistered = false;
    private long lastRmsEmitMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        HigeaReminderReceiver.ensureChannel(this);
        requestMediaPermissionsIfNeeded();
    }

    @Override
    public void onStart() {
        super.onStart();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> request.grant(request.getResources()));
                }
            });
            if (!bridgeRegistered) {
                webView.addJavascriptInterface(new NativeSpeechBridge(), "HigeaNativeSpeech");
                webView.addJavascriptInterface(new NativeAndroidBridge(), "HigeaNativeAndroid");
                bridgeRegistered = true;
            }
        }
    }

    @Override
    public void onDestroy() {
        destroySpeechRecognizer();
        super.onDestroy();
    }

    private void destroySpeechRecognizer() {
        if (speechRecognizer != null) {
            try {
                speechRecognizer.cancel();
                speechRecognizer.destroy();
            } catch (Exception ignored) {
            }
            speechRecognizer = null;
        }
    }

    private void emitSpeechEvent(JSONObject payload) {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        final String js = "window.__higeaNativeSpeechEvent && window.__higeaNativeSpeechEvent(" + payload.toString() + ");";
        runOnUiThread(() -> {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }

    private void requestMediaPermissionsIfNeeded() {
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), PERMISSION_REQUEST_CODE);
        }
    }

    private class NativeAndroidBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public boolean hasNotificationPermission() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true;
            return ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(() -> requestMediaPermissionsIfNeeded());
        }

        @JavascriptInterface
        public boolean showNotification(final String title, final String body, final int notifId) {
            try {
                if (!hasNotificationPermission()) {
                    requestNotificationPermission();
                    return false;
                }
                HigeaReminderReceiver.ensureChannel(MainActivity.this);
                int id = notifId > 0 ? notifId : (int) (System.currentTimeMillis() & 0x7fffffff);

                Intent openIntent = new Intent(MainActivity.this, MainActivity.class);
                openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent contentIntent = PendingIntent.getActivity(MainActivity.this, id, openIntent, flags);

                NotificationCompat.Builder builder = new NotificationCompat.Builder(
                    MainActivity.this,
                    HigeaReminderReceiver.CHANNEL_ID
                )
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(title != null && !title.trim().isEmpty() ? title : "Higea Clínica")
                    .setContentText(body != null ? body : "")
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(body != null ? body : ""))
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setAutoCancel(true)
                    .setDefaults(NotificationCompat.DEFAULT_ALL)
                    .setContentIntent(contentIntent);

                NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (manager != null) {
                    manager.notify(id, builder.build());
                    return true;
                }
                return false;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean scheduleReminder(final String title, final String body, final long triggerAtMillis, final int requestCode) {
            try {
                if (!hasNotificationPermission()) {
                    requestNotificationPermission();
                }
                HigeaReminderReceiver.ensureChannel(MainActivity.this);
                AlarmManager alarmManager = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                if (alarmManager == null) return false;

                int reqId = requestCode > 0 ? requestCode : (int) (System.currentTimeMillis() & 0x7fffffff);
                Intent intent = new Intent(MainActivity.this, HigeaReminderReceiver.class);
                intent.putExtra(HigeaReminderReceiver.EXTRA_TITLE, title);
                intent.putExtra(HigeaReminderReceiver.EXTRA_BODY, body);
                intent.putExtra(HigeaReminderReceiver.EXTRA_NOTIF_ID, reqId);

                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent pendingIntent = PendingIntent.getBroadcast(MainActivity.this, reqId, intent, flags);

                long safeTrigger = Math.max(System.currentTimeMillis() + 3000L, triggerAtMillis);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, safeTrigger, pendingIntent);
                } else {
                    alarmManager.set(AlarmManager.RTC_WAKEUP, safeTrigger, pendingIntent);
                }
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean addToCalendar(
            final String title,
            final String description,
            final String location,
            final long startMillis,
            final long endMillis
        ) {
            try {
                runOnUiThread(() -> {
                    Intent intent = new Intent(Intent.ACTION_INSERT)
                        .setData(CalendarContract.Events.CONTENT_URI)
                        .putExtra(CalendarContract.Events.TITLE, title != null ? title : "Cita Médica Higea")
                        .putExtra(CalendarContract.Events.DESCRIPTION, description != null ? description : "")
                        .putExtra(CalendarContract.Events.EVENT_LOCATION, location != null ? location : "Clínica Higea")
                        .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, startMillis)
                        .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, endMillis > startMillis ? endMillis : startMillis + 30 * 60 * 1000L);
                    startActivity(intent);
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean shareText(final String title, final String text) {
            try {
                runOnUiThread(() -> {
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType("text/plain");
                    sendIntent.putExtra(Intent.EXTRA_SUBJECT, title != null ? title : "Información Clínica Higea");
                    sendIntent.putExtra(Intent.EXTRA_TEXT, text != null ? text : "");
                    Intent chooser = Intent.createChooser(sendIntent, title != null ? title : "Compartir con...");
                    startActivity(chooser);
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean dialEmergency(final String phone) {
            try {
                final String cleaned = (phone != null && !phone.trim().isEmpty()) ? phone.trim() : "911";
                runOnUiThread(() -> {
                    Intent dialIntent = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + cleaned));
                    startActivity(dialIntent);
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public void vibrate(final int durationMs) {
            try {
                int ms = Math.max(15, Math.min(400, durationMs));
                Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (vibrator == null || !vibrator.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vibrator.vibrate(ms);
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public boolean setClockAlarm(final String label, final int hour, final int minute, final boolean daily) {
            try {
                final int safeHour = Math.max(0, Math.min(23, hour));
                final int safeMinute = Math.max(0, Math.min(59, minute));
                final String safeLabel = (label != null && !label.trim().isEmpty()) ? label.trim() : "Medicamento Higea";
                runOnUiThread(() -> {
                    Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM)
                        .putExtra(AlarmClock.EXTRA_MESSAGE, safeLabel)
                        .putExtra(AlarmClock.EXTRA_HOUR, safeHour)
                        .putExtra(AlarmClock.EXTRA_MINUTES, safeMinute)
                        .putExtra(AlarmClock.EXTRA_SKIP_UI, true);
                    if (daily) {
                        ArrayList<Integer> days = new ArrayList<>();
                        days.add(Calendar.SUNDAY);
                        days.add(Calendar.MONDAY);
                        days.add(Calendar.TUESDAY);
                        days.add(Calendar.WEDNESDAY);
                        days.add(Calendar.THURSDAY);
                        days.add(Calendar.FRIDAY);
                        days.add(Calendar.SATURDAY);
                        intent.putIntegerArrayListExtra(AlarmClock.EXTRA_DAYS, days);
                    }
                    startActivity(intent);
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean dismissClockAlarm(final String label) {
            try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false;
                final String safeLabel = (label != null && !label.trim().isEmpty()) ? label.trim() : "Medicamento Higea";
                runOnUiThread(() -> {
                    try {
                        Intent intent = new Intent(AlarmClock.ACTION_DISMISS_ALARM)
                            .putExtra(AlarmClock.EXTRA_ALARM_SEARCH_MODE, AlarmClock.ALARM_SEARCH_MODE_LABEL)
                            .putExtra(AlarmClock.EXTRA_MESSAGE, safeLabel);
                        startActivity(intent);
                    } catch (Exception ignored) {
                    }
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean cancelReminder(final int requestCode) {
            try {
                AlarmManager alarmManager = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                if (alarmManager == null) return false;
                Intent intent = new Intent(MainActivity.this, HigeaReminderReceiver.class);
                int flags = PendingIntent.FLAG_NO_CREATE;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent pendingIntent = PendingIntent.getBroadcast(MainActivity.this, requestCode, intent, flags);
                if (pendingIntent != null) {
                    alarmManager.cancel(pendingIntent);
                    pendingIntent.cancel();
                }
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    private class NativeSpeechBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return SpeechRecognizer.isRecognitionAvailable(MainActivity.this);
        }

        @JavascriptInterface
        public boolean hasAudioPermission() {
            return ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void requestAudioPermission() {
            runOnUiThread(() -> requestMediaPermissionsIfNeeded());
        }

        @JavascriptInterface
        public void startListening(final String lang) {
            runOnUiThread(() -> {
                if (!hasAudioPermission()) {
                    requestMediaPermissionsIfNeeded();
                    try {
                        JSONObject err = new JSONObject();
                        err.put("type", "error");
                        err.put("code", 9);
                        emitSpeechEvent(err);
                    } catch (Exception ignored) {
                    }
                    return;
                }

                try {
                    destroySpeechRecognizer();
                    speechRecognizer = SpeechRecognizer.createSpeechRecognizer(MainActivity.this);
                    speechRecognizer.setRecognitionListener(new RecognitionListener() {
                        @Override
                        public void onReadyForSpeech(Bundle params) {
                            try {
                                JSONObject ev = new JSONObject();
                                ev.put("type", "ready");
                                emitSpeechEvent(ev);
                            } catch (Exception ignored) {
                            }
                        }

                        @Override
                        public void onBeginningOfSpeech() {}

                        @Override
                        public void onRmsChanged(float rmsdB) {
                            long now = SystemClock.uptimeMillis();
                            if (now - lastRmsEmitMs < 75L) return;
                            lastRmsEmitMs = now;
                            double norm = Math.max(0.0, Math.min(1.0, (rmsdB + 2.0) / 12.0));
                            try {
                                JSONObject ev = new JSONObject();
                                ev.put("type", "rms");
                                ev.put("level", norm);
                                emitSpeechEvent(ev);
                            } catch (Exception ignored) {
                            }
                        }

                        @Override
                        public void onBufferReceived(byte[] buffer) {}

                        @Override
                        public void onEndOfSpeech() {
                            try {
                                JSONObject ev = new JSONObject();
                                ev.put("type", "end");
                                emitSpeechEvent(ev);
                            } catch (Exception ignored) {
                            }
                        }

                        @Override
                        public void onError(int error) {
                            try {
                                JSONObject ev = new JSONObject();
                                ev.put("type", "error");
                                ev.put("code", error);
                                emitSpeechEvent(ev);
                            } catch (Exception ignored) {
                            }
                        }

                        @Override
                        public void onResults(Bundle results) {
                            ArrayList<String> matches = results != null
                                ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                                : null;
                            String text = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                            try {
                                JSONObject ev = new JSONObject();
                                ev.put("type", "final");
                                ev.put("text", text != null ? text : "");
                                emitSpeechEvent(ev);
                            } catch (Exception ignored) {
                            }
                        }

                        @Override
                        public void onPartialResults(Bundle partialResults) {
                            ArrayList<String> matches = partialResults != null
                                ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                                : null;
                            String text = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                            if (text == null || text.trim().isEmpty()) return;
                            try {
                                JSONObject ev = new JSONObject();
                                ev.put("type", "partial");
                                ev.put("text", text);
                                emitSpeechEvent(ev);
                            } catch (Exception ignored) {
                            }
                        }

                        @Override
                        public void onEvent(int eventType, Bundle params) {}
                    });

                    String locale = (lang != null && !lang.trim().isEmpty()) ? lang.trim() : "es-CR";
                    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, locale);
                    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                    intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                    intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
                    intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1300L);
                    speechRecognizer.startListening(intent);
                } catch (Exception e) {
                    try {
                        JSONObject err = new JSONObject();
                        err.put("type", "error");
                        err.put("code", -1);
                        err.put("message", e.getMessage() != null ? e.getMessage() : "init_failed");
                        emitSpeechEvent(err);
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(() -> destroySpeechRecognizer());
        }
    }
}
