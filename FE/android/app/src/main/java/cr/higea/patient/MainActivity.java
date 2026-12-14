package cr.higea.patient;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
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
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), PERMISSION_REQUEST_CODE);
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
