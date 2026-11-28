package fr.superessence.mapolice;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Collections;

/**
 * Ma Police — coquille Android : l'appli web (assets/www) tourne dans une WebView,
 * servie sur une adresse https locale (aucun accès Internet : tout reste sur le téléphone).
 * Ajoute ce qu'une WebView ne sait pas faire seule : appareil photo / galerie,
 * enregistrement dans Téléchargements, partage.
 */
public class MainActivity extends Activity {
    static final String HOTE = "appassets.mapolice";
    static final int REQ_FICHIER = 41;

    private WebView web;
    private ValueCallback<Uri[]> enAttente;
    private Uri photoUri;

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        web = new WebView(this);
        web.setBackgroundColor(0xFF000000);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!HOTE.equals(u.getHost())) return null;
                String chemin = u.getPath();
                if (chemin == null || chemin.equals("/")) chemin = "/index.html";
                if (chemin.contains("..")) return introuvable();
                try {
                    InputStream in = getAssets().open("www" + chemin);
                    String type = typeMime(chemin);
                    WebResourceResponse r = new WebResourceResponse(type, type.startsWith("text") || type.contains("javascript") || type.contains("json") ? "utf-8" : null, in);
                    r.setResponseHeaders(Collections.singletonMap("Cache-Control", "no-cache"));
                    return r;
                } catch (IOException e) {
                    return introuvable();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOTE.equals(u.getHost())) return false;
                // lien externe éventuel : navigateur du téléphone
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignore) { }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> rappel, FileChooserParams params) {
                if (enAttente != null) enAttente.onReceiveValue(null);
                enAttente = rappel;
                Intent i;
                if (params.isCaptureEnabled()) {
                    // « Photo » : appli appareil photo, image pleine résolution écrite dans notre cache
                    String nom = "photos/feuille-" + System.currentTimeMillis() + ".jpg";
                    File f = new File(getCacheDir(), nom);
                    //noinspection ResultOfMethodCallIgnored
                    f.getParentFile().mkdirs();
                    photoUri = FichiersProvider.uriPour(MainActivity.this, nom);
                    i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    i.putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
                    i.setClipData(ClipData.newRawUri("", photoUri));
                    i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } else {
                    // « Galerie »
                    photoUri = null;
                    i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("image/*");
                }
                try {
                    startActivityForResult(i, REQ_FICHIER);
                    return true;
                } catch (ActivityNotFoundException e) {
                    enAttente = null;
                    return false; // la page affiche alors son propre message
                }
            }
        });

        web.addJavascriptInterface(new Pont(), "MPAndroid");
        if (etat != null) web.restoreState(etat);
        else web.loadUrl("https://" + HOTE + "/index.html");
    }

    private static WebResourceResponse introuvable() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Introuvable", null, null);
    }

    static String typeMime(String p) {
        p = p.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FICHIER || enAttente == null) return;
        Uri[] resultat = null;
        if (res == RESULT_OK) {
            if (photoUri != null) {
                File f = FichiersProvider.fichier(this, photoUri);
                if (f != null && f.length() > 0) resultat = new Uri[]{photoUri};
            } else if (data != null && data.getData() != null) {
                resultat = new Uri[]{data.getData()};
            }
        }
        enAttente.onReceiveValue(resultat);
        enAttente = null;
    }

    @Override
    public void onBackPressed() {
        // le bouton retour suit l'historique de l'appli (écrans et tiroirs)
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onPause() { super.onPause(); if (web != null) web.onPause(); }

    @Override
    protected void onResume() { super.onResume(); if (web != null) web.onResume(); }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    /** Appelé depuis la page : window.MPAndroid.enregistrer(...) / partager(...). */
    class Pont {
        @JavascriptInterface
        public String enregistrer(String nom, String mime, String base64) {
            byte[] octets = Base64.decode(base64, Base64.DEFAULT);
            nom = nettoyer(nom);
            if (Build.VERSION.SDK_INT >= 29) {
                try {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.MediaColumns.DISPLAY_NAME, nom);
                    cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    cv.put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/Ma Police");
                    Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (u == null) return "erreur";
                    try (OutputStream o = getContentResolver().openOutputStream(u)) {
                        if (o == null) return "erreur";
                        o.write(octets);
                    }
                    return "ok";
                } catch (Exception e) {
                    return "erreur";
                }
            }
            // Android 9 et moins : pas d'écriture libre dans Téléchargements sans permission → partage
            return partager(nom, mime, base64, "") ? "partage" : "erreur";
        }

        @JavascriptInterface
        public boolean partager(String nom, String mime, String base64, String texte) {
            try {
                nom = nettoyer(nom);
                File f = new File(getCacheDir(), "partage/" + nom);
                //noinspection ResultOfMethodCallIgnored
                f.getParentFile().mkdirs();
                try (FileOutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(base64, Base64.DEFAULT)); }
                Uri u = FichiersProvider.uriPour(MainActivity.this, "partage/" + nom);
                final Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, u);
                if (texte != null && !texte.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, texte);
                i.setClipData(ClipData.newRawUri(nom, u));
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(i, "Partager")));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        private String nettoyer(String n) {
            String s = n == null ? "ma-police" : n.replaceAll("[^A-Za-z0-9._-]", "-");
            return s.isEmpty() ? "ma-police" : s;
        }
    }
}
