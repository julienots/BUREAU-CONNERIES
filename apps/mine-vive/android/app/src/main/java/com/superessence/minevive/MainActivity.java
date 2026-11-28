package com.superessence.minevive;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Coquille Android de Mine Vive : un WebView qui sert l'appli embarquée (assets),
 * l'appareil photo / la galerie pour <input type=file>, l'enregistrement des exports
 * dans Téléchargements/MineVive et le partage.
 */
public class MainActivity extends Activity {
    private static final int REQ_FILE = 41;
    private static final String HOST = "appassets.androidplatform.net";
    private static final String AUTH = "com.superessence.minevive.files";

    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private Uri photoUri;

    @Override
    protected void onCreate(Bundle state) {
        SplashScreen.installSplashScreen(this);
        super.onCreate(state);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF000000);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        // Zones sûres : on garde le contenu hors des barres système et de l'encoche.
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setTextZoom(100);
        web.setBackgroundColor(0xFF000000);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return loader.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !HOST.equals(req.getUrl().getHost());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                return openChooser(p != null && p.isCaptureEnabled());
            }
        });
        web.addJavascriptInterface(new Bridge(), "MineViveAndroid");

        if (state != null) web.restoreState(state);
        if (web.getUrl() == null) web.loadUrl("https://" + HOST + "/assets/index.html");
    }

    private boolean openChooser(boolean camera) {
        if (camera) {
            try {
                File dir = new File(getCacheDir(), "photos");
                dir.mkdirs();
                File f = new File(dir, "photo_" + System.currentTimeMillis() + ".jpg");
                photoUri = FileProvider.getUriForFile(this, AUTH, f);
                Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                cam.putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
                cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivityForResult(cam, REQ_FILE);
                return true;
            } catch (Exception e) {
                photoUri = null; // pas d'appli photo : on bascule sur la galerie
            }
        }
        photoUri = null;
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType("image/*");
        try {
            startActivityForResult(Intent.createChooser(pick, "Choisir un dessin"), REQ_FILE);
            return true;
        } catch (ActivityNotFoundException e) {
            fileCb.onReceiveValue(null);
            fileCb = null;
            Toast.makeText(this, "Aucune appli pour choisir une image", Toast.LENGTH_LONG).show();
            return true;
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FILE || fileCb == null) return;
        Uri[] out = null;
        if (res == RESULT_OK) {
            if (photoUri != null) out = new Uri[]{photoUri};
            else if (data != null && data.getData() != null) out = new Uri[]{data.getData()};
        }
        fileCb.onReceiveValue(out);
        fileCb = null;
        photoUri = null;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("(window.mvBack && window.mvBack()) ? 'y' : 'n'", r -> {
            if (r == null || !r.contains("y")) finish();
        });
    }

    @Override
    protected void onPause() { web.onPause(); super.onPause(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    protected void onDestroy() {
        if (web != null) { web.removeJavascriptInterface("MineViveAndroid"); web.destroy(); }
        super.onDestroy();
    }

    private static String safeName(String n) {
        String s = n == null ? "export" : n.replaceAll("[^A-Za-z0-9._-]", "_");
        return s.isEmpty() ? "export" : s;
    }

    private class Bridge {
        @JavascriptInterface
        public String saveFile(String name, String mime, String b64) {
            JSONObject r = new JSONObject();
            try {
                name = safeName(name);
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                // copie privée pour le partage
                File dir = new File(getCacheDir(), "exports");
                dir.mkdirs();
                try (FileOutputStream o = new FileOutputStream(new File(dir, name))) { o.write(bytes); }
                String where;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver cr = getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/MineVive");
                    Uri u = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (u == null) throw new Exception("MediaStore");
                    try (OutputStream o = cr.openOutputStream(u)) { if (o == null) throw new Exception("flux"); o.write(bytes); }
                    where = "Téléchargements/MineVive";
                } else {
                    File ext = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "MineVive");
                    ext.mkdirs();
                    try (FileOutputStream o = new FileOutputStream(new File(ext, name))) { o.write(bytes); }
                    where = "le dossier de l'appli (utilise Partager)";
                }
                r.put("ok", true).put("where", where).put("name", name);
            } catch (Throwable e) {
                try { r.put("ok", false).put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) { }
            }
            return r.toString();
        }

        @JavascriptInterface
        public void shareFile(String name, String mime) {
            runOnUiThread(() -> {
                try {
                    File f = new File(new File(getCacheDir(), "exports"), safeName(name));
                    Uri u = FileProvider.getUriForFile(MainActivity.this, AUTH, f);
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType(mime);
                    i.putExtra(Intent.EXTRA_STREAM, u);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(i, "Partager"));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Partage impossible", Toast.LENGTH_LONG).show();
                }
            });
        }
    }
}
