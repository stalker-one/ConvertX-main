package app.convertx.converter;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {

    private static final int FILE_CHOOSER_REQUEST_CODE = 1001;
    private static final int COSMIC_BG = Color.parseColor("#060714");
    private static final int MAX_SAVE_BYTES = 50 * 1024 * 1024;
    private static final String LOCAL_APP_URL = "file:///android_asset/www/index.html";
    private static final String OFFLINE_ASSET_URL = "file:///android_asset/offline.html";
    private static final String RELEASES_URL = "https://github.com/stalker-one/ConvertX-main/releases";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private String remoteUrl = "";
    private String remoteHost = "";
    private volatile boolean isShowingLocalApp = true;
    private volatile boolean isShowingOfflinePage = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null) {
            window.setStatusBarColor(COSMIC_BG);
            window.setNavigationBarColor(COSMIC_BG);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(COSMIC_BG);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new ConvertXAndroidBridge(), "ConvertXAndroid");
        webView.addJavascriptInterface(new OfflineFallbackBridge(), "ConvertXNative");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String raw = uri.toString();
                String scheme = uri.getScheme();
                if ("file".equalsIgnoreCase(scheme)
                    && (raw.startsWith(LOCAL_APP_URL) || raw.startsWith(OFFLINE_ASSET_URL))) {
                    return false;
                }
                String host = uri.getHost();
                if (!isShowingLocalApp
                    && "https".equalsIgnoreCase(scheme)
                    && host != null
                    && !remoteHost.isEmpty()
                    && host.equalsIgnoreCase(remoteHost)) {
                    return false;
                }
                openExternalIfSafe(uri);
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame() || isShowingLocalApp) return;
                int code = error != null ? error.getErrorCode() : 0;
                String description = error != null && error.getDescription() != null
                    ? error.getDescription().toString()
                    : "Unable to connect to the optional remote server.";
                showOfflinePage("ERR " + code, description);
            }

            @Override
            public void onReceivedHttpError(
                WebView view,
                WebResourceRequest request,
                WebResourceResponse errorResponse
            ) {
                if (!request.isForMainFrame() || isShowingLocalApp || errorResponse == null) return;
                int status = errorResponse.getStatusCode();
                if (status < 400) return;
                String reason = status == 404
                    ? "That optional remote server returned HTTP 404. Tap Use Offline App to continue locally."
                    : "That optional remote server returned HTTP " + status + ". Tap Use Offline App to continue locally.";
                showOfflinePage("HTTP " + status, reason);
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                if (!isShowingLocalApp) {
                    showOfflinePage("SSL ERROR", "Secure TLS verification failed. Tap Use Offline App to stay local.");
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                WebView view,
                ValueCallback<Uri[]> callback,
                FileChooserParams params
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST_CODE);
                } catch (Exception e) {
                    Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                    fallback.addCategory(Intent.CATEGORY_OPENABLE);
                    fallback.setType("*/*");
                    fallback.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(
                        Intent.createChooser(fallback, "Select file to convert"),
                        FILE_CHOOSER_REQUEST_CODE
                    );
                }
                return true;
            }
        });

        // Used only when the user voluntarily switches into an optional remote https:// server
        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (isShowingLocalApp || url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) {
                return;
            }
            try {
                Uri downloadUri = Uri.parse(url);
                DownloadManager.Request request = new DownloadManager.Request(downloadUri);
                String fileName = sanitizeFileName(URLUtil.guessFileName(url, contentDisposition, mimetype));
                request.setMimeType(mimetype);
                if (downloadUri.getHost() != null
                    && !remoteHost.isEmpty()
                    && downloadUri.getHost().equalsIgnoreCase(remoteHost)) {
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null) {
                        request.addRequestHeader("cookie", cookies);
                    }
                }
                request.addRequestHeader("User-Agent", userAgent);
                request.setTitle(fileName);
                request.setDescription("Downloading converted file from ConvertX");
                request.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                );
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);

                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) {
                    dm.enqueue(request);
                    Toast.makeText(this, "Downloading " + fileName, Toast.LENGTH_SHORT).show();
                }
            } catch (Exception e) {
                openExternalIfSafe(Uri.parse(url));
            }
        });

        // Always launch directly into the bundled standalone offline app — zero remote web URL dependency
        openLocalApp();
    }

    private void openLocalApp() {
        isShowingLocalApp = true;
        isShowingOfflinePage = false;
        remoteUrl = "";
        remoteHost = "";
        webView.loadUrl(LOCAL_APP_URL);
    }

    private boolean openRemoteServerInternal(String rawUrl, String path) {
        String normalized = sanitizeHttpsUrl(rawUrl);
        if (normalized == null) return false;
        Uri parsed = Uri.parse(normalized);
        remoteUrl = normalized;
        remoteHost = parsed.getHost() != null ? parsed.getHost() : "";
        isShowingLocalApp = false;
        isShowingOfflinePage = false;
        String suffix = (path != null && path.startsWith("/")) ? path : "/";
        webView.loadUrl(remoteUrl + suffix);
        return true;
    }

    private void showOfflinePage(String code, String reason) {
        isShowingLocalApp = false;
        isShowingOfflinePage = true;
        String offlineUrl = Uri.parse(OFFLINE_ASSET_URL)
            .buildUpon()
            .appendQueryParameter("url", remoteUrl)
            .appendQueryParameter("code", code != null ? code : "")
            .appendQueryParameter("reason", reason != null ? reason : "")
            .build()
            .toString();
        webView.loadUrl(offlineUrl);
    }

    private String sanitizeHttpsUrl(String candidate) {
        if (candidate == null) return null;
        String trimmed = candidate.trim();
        if (trimmed.isEmpty()) return null;
        try {
            Uri uri = Uri.parse(trimmed);
            if (!"https".equalsIgnoreCase(uri.getScheme())) return null;
            if (uri.getHost() == null || uri.getHost().isEmpty()) return null;
            if (uri.getUserInfo() != null && !uri.getUserInfo().isEmpty()) return null;
            String normalized = uri.buildUpon().query(null).fragment(null).build().toString();
            while (normalized.endsWith("/")) {
                normalized = normalized.substring(0, normalized.length() - 1);
            }
            return normalized;
        } catch (Exception e) {
            return null;
        }
    }

    private String sanitizeFileName(String raw) {
        if (raw == null) return "converted-file";
        String cleaned = raw
            .replace('\\', '_')
            .replace('/', '_')
            .replaceAll("[\\r\\n\\t\\u0000-\\u001f:*?\"<>|]+", "_")
            .replaceAll("\\.\\.+", "_")
            .trim();
        while (cleaned.startsWith(".")) {
            cleaned = cleaned.substring(1);
        }
        if (cleaned.length() > 140) {
            cleaned = cleaned.substring(0, 140);
        }
        return cleaned.isEmpty() ? "converted-file" : cleaned;
    }

    private void openExternalIfSafe(Uri uri) {
        if (uri == null) return;
        String scheme = uri.getScheme();
        if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) {
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Exception ignored) {
        }
    }

    private String jsonResult(boolean ok, String error) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("ok", ok);
            if (error != null && !error.isEmpty()) {
                obj.put("error", error);
            }
            return obj.toString();
        } catch (Exception e) {
            return ok ? "{\"ok\":true}" : "{\"ok\":false,\"error\":\"Save failed\"}";
        }
    }

    private class ConvertXAndroidBridge {
        @JavascriptInterface
        public String saveFile(String base64Data, String fileName, String mimeType) {
            if (!isShowingLocalApp) {
                return jsonResult(false, "Unavailable outside offline app.");
            }
            if (base64Data == null || base64Data.isEmpty()) {
                return jsonResult(false, "Converted file data is empty.");
            }
            byte[] bytes;
            try {
                bytes = Base64.decode(base64Data, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                return jsonResult(false, "Invalid converted file encoding.");
            }
            if (bytes.length == 0 || bytes.length > MAX_SAVE_BYTES) {
                return jsonResult(false, "File exceeds the 50 MB Android save limit.");
            }

            String safeName = sanitizeFileName(fileName);
            String safeMime = (mimeType != null && !mimeType.trim().isEmpty())
                ? mimeType.trim()
                : "application/octet-stream";

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/ConvertX");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    Uri itemUri = resolver.insert(collection, values);
                    if (itemUri == null) {
                        return jsonResult(false, "Could not create file in Downloads.");
                    }
                    try (OutputStream out = resolver.openOutputStream(itemUri)) {
                        if (out == null) {
                            resolver.delete(itemUri, null, null);
                            return jsonResult(false, "Could not open Downloads stream.");
                        }
                        out.write(bytes);
                        out.flush();
                    }
                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    resolver.update(itemUri, values, null, null);
                } else {
                    File downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    File targetDir = new File(downloads, "ConvertX");
                    if (!targetDir.exists() && !targetDir.mkdirs()) {
                        return jsonResult(false, "Could not access Downloads folder.");
                    }
                    File outFile = new File(targetDir, safeName);
                    String canonicalDir = targetDir.getCanonicalPath() + File.separator;
                    if (!outFile.getCanonicalPath().startsWith(canonicalDir)) {
                        return jsonResult(false, "Invalid output file name.");
                    }
                    try (FileOutputStream out = new FileOutputStream(outFile)) {
                        out.write(bytes);
                        out.flush();
                    }
                }
                final String toastName = safeName;
                runOnUiThread(() ->
                    Toast.makeText(MainActivity.this, "Saved " + toastName + " to Downloads/ConvertX", Toast.LENGTH_SHORT).show()
                );
                return jsonResult(true, null);
            } catch (Exception e) {
                return jsonResult(false, "Failed to save file to Downloads.");
            }
        }

        @JavascriptInterface
        public boolean openRemoteServer(String url) {
            if (!isShowingLocalApp) return false;
            String normalized = sanitizeHttpsUrl(url);
            if (normalized == null) return false;
            runOnUiThread(() -> openRemoteServerInternal(normalized, "/"));
            return true;
        }

        @JavascriptInterface
        public void openReleases() {
            if (!isShowingLocalApp) return;
            runOnUiThread(() -> openExternalIfSafe(Uri.parse(RELEASES_URL)));
        }
    }

    private class OfflineFallbackBridge {
        @JavascriptInterface
        public void openLocalApp() {
            if (!isShowingOfflinePage) return;
            runOnUiThread(MainActivity.this::openLocalApp);
        }

        @JavascriptInterface
        public void retry() {
            if (!isShowingOfflinePage) return;
            runOnUiThread(() -> {
                if (!remoteUrl.isEmpty()) {
                    openRemoteServerInternal(remoteUrl, "/");
                } else {
                    MainActivity.this.openLocalApp();
                }
            });
        }

        @JavascriptInterface
        public void openLogin() {
            if (!isShowingOfflinePage) return;
            runOnUiThread(() -> {
                if (!remoteUrl.isEmpty()) {
                    openRemoteServerInternal(remoteUrl, "/login");
                } else {
                    MainActivity.this.openLocalApp();
                }
            });
        }

        @JavascriptInterface
        public boolean saveServerUrl(String url) {
            if (!isShowingOfflinePage) return false;
            String normalized = sanitizeHttpsUrl(url);
            if (normalized == null) return false;
            runOnUiThread(() -> openRemoteServerInternal(normalized, "/"));
            return true;
        }

        @JavascriptInterface
        public void resetServerUrl() {
            if (!isShowingOfflinePage) return;
            runOnUiThread(MainActivity.this::openLocalApp);
        }

        @JavascriptInterface
        public void openReleases() {
            if (!isShowingOfflinePage) return;
            runOnUiThread(() -> openExternalIfSafe(Uri.parse(RELEASES_URL)));
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onStop() {
        super.onStop();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST_CODE && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                ClipData clipData = data.getClipData();
                if (clipData != null && clipData.getItemCount() > 0) {
                    results = new Uri[clipData.getItemCount()];
                    for (int i = 0; i < clipData.getItemCount(); i++) {
                        results[i] = clipData.getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[] { data.getData() };
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && !isShowingLocalApp) {
            if (webView.canGoBack() && !isShowingOfflinePage) {
                webView.goBack();
            } else {
                openLocalApp();
            }
            return;
        }
        super.onBackPressed();
    }
}
