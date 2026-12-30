package app.convertx.converter;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Environment;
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

public class MainActivity extends Activity {

    private static final int FILE_CHOOSER_REQUEST_CODE = 1001;
    private static final int COSMIC_BG = Color.parseColor("#060714");
    private static final String PREFS_NAME = "convertx_prefs";
    private static final String KEY_SERVER_URL = "server_url";
    private static final String OFFLINE_ASSET_URL = "file:///android_asset/offline.html";
    private static final String RELEASES_URL = "https://github.com/stalker-one/ConvertX-main/releases";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private SharedPreferences prefs;
    private String appUrl;
    private String appHost;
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

        prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String saved = sanitizeHttpsUrl(prefs.getString(KEY_SERVER_URL, null));
        setActiveServerUrl(saved != null ? saved : BuildConfig.APP_URL);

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

        webView.addJavascriptInterface(new NativeBridge(), "ConvertXNative");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("file".equalsIgnoreCase(scheme) && uri.toString().startsWith(OFFLINE_ASSET_URL)) {
                    return false;
                }
                String host = uri.getHost();
                if ("https".equalsIgnoreCase(scheme)
                    && host != null
                    && (host.equalsIgnoreCase(appHost) || host.endsWith(".run.app"))) {
                    return false;
                }
                openExternalIfSafe(uri);
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                int code = error != null ? error.getErrorCode() : 0;
                String description = error != null && error.getDescription() != null
                    ? error.getDescription().toString()
                    : "Unable to connect to the ConvertX server.";
                showOfflinePage("ERR " + code, description);
            }

            @Override
            public void onReceivedHttpError(
                WebView view,
                WebResourceRequest request,
                WebResourceResponse errorResponse
            ) {
                if (!request.isForMainFrame() || errorResponse == null) return;
                int status = errorResponse.getStatusCode();
                if (status < 400) return;
                String reason = status == 404
                    ? "The hosted ConvertX server returned HTTP 404 (not currently live). Republish the app or enter a working https:// server URL below."
                    : "The ConvertX server returned HTTP " + status + ". Try again or switch server URLs below.";
                showOfflinePage("HTTP " + status, reason);
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                showOfflinePage("SSL ERROR", "Secure TLS verification failed. Check your connection or server URL.");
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

        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            try {
                Uri downloadUri = Uri.parse(url);
                DownloadManager.Request request = new DownloadManager.Request(downloadUri);
                String fileName = URLUtil.guessFileName(url, contentDisposition, mimetype);
                request.setMimeType(mimetype);
                if (downloadUri.getHost() != null && downloadUri.getHost().equalsIgnoreCase(appHost)) {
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

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            loadServerPath("/");
        }
    }

    private void setActiveServerUrl(String rawUrl) {
        String clean = sanitizeHttpsUrl(rawUrl);
        if (clean == null) {
            clean = sanitizeHttpsUrl(BuildConfig.APP_URL);
        }
        if (clean == null) {
            clean = "https://github.com/stalker-one/ConvertX-main";
        }
        appUrl = clean;
        Uri parsed = Uri.parse(appUrl);
        appHost = parsed.getHost() != null ? parsed.getHost() : "";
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

    private void loadServerPath(String path) {
        isShowingOfflinePage = false;
        String suffix = (path != null && path.startsWith("/")) ? path : "/";
        webView.loadUrl(appUrl + suffix);
    }

    private void showOfflinePage(String code, String reason) {
        isShowingOfflinePage = true;
        String offlineUrl = Uri.parse(OFFLINE_ASSET_URL)
            .buildUpon()
            .appendQueryParameter("url", appUrl)
            .appendQueryParameter("code", code != null ? code : "")
            .appendQueryParameter("reason", reason != null ? reason : "")
            .build()
            .toString();
        webView.loadUrl(offlineUrl);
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

    private class NativeBridge {
        @JavascriptInterface
        public void retry() {
            if (!isShowingOfflinePage) return;
            runOnUiThread(() -> loadServerPath("/"));
        }

        @JavascriptInterface
        public void openLogin() {
            if (!isShowingOfflinePage) return;
            runOnUiThread(() -> loadServerPath("/login"));
        }

        @JavascriptInterface
        public boolean saveServerUrl(String url) {
            if (!isShowingOfflinePage) return false;
            String normalized = sanitizeHttpsUrl(url);
            if (normalized == null) return false;
            prefs.edit().putString(KEY_SERVER_URL, normalized).apply();
            runOnUiThread(() -> {
                setActiveServerUrl(normalized);
                loadServerPath("/");
            });
            return true;
        }

        @JavascriptInterface
        public void resetServerUrl() {
            if (!isShowingOfflinePage) return;
            prefs.edit().remove(KEY_SERVER_URL).apply();
            runOnUiThread(() -> {
                setActiveServerUrl(BuildConfig.APP_URL);
                loadServerPath("/");
            });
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
        if (webView != null && webView.canGoBack() && !isShowingOfflinePage) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null && !isShowingOfflinePage) {
            webView.saveState(outState);
        }
    }
}
