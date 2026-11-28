package code.yslab.atlas

import android.annotation.SuppressLint
import android.app.Activity
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream

class AtlasActivity : Activity() {
    private lateinit var atlas: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        atlas = WebView(this)
        atlas.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false
        }
        WebView.setWebContentsDebuggingEnabled(applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        atlas.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return !isGameAsset(request.url)
            }
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                if (isGameAsset(request.url)) loader.shouldInterceptRequest(request.url)?.let { return it }
                return WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(byteArrayOf()))
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            val viewport = FrameLayout(this)
            viewport.addView(atlas)
            viewport.setOnApplyWindowInsetsListener { view, insets ->
                val safe = insets.getInsets(WindowInsets.Type.systemBars() or
                    WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
                // WebView already occupies the safe rectangle. Passing the same insets
                // down would apply keyboard or display cutout space a second time.
                WindowInsets.CONSUMED
            }
            setContentView(viewport)
        } else {
            setContentView(atlas)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, ::dispatchGameBack
            )
        }
        fullscreen()
        atlas.loadUrl("https://appassets.androidplatform.net/assets/index.html")
    }

    private fun isGameAsset(uri: Uri) = uri.scheme == "https" &&
        uri.host == WebViewAssetLoader.DEFAULT_DOMAIN && uri.path?.startsWith("/assets/") == true

    @Suppress("DEPRECATION")
    private fun fullscreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.insetsController?.apply {
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsets.Type.systemBars())
            }
        } else {
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        }
    }

    override fun onWindowFocusChanged(focus: Boolean) {
        super.onWindowFocusChanged(focus)
        if (focus) fullscreen()
    }
    override fun onResume() {
        super.onResume()
        atlas.onResume()
        atlas.evaluateJavascript("window.dispatchEvent(new Event('atlas-audio-resume'))", null)
    }

    override fun onPause() {
        atlas.evaluateJavascript("window.dispatchEvent(new Event('atlas-audio-pause'))", null)
        atlas.onPause()
        super.onPause()
    }
    private fun dispatchGameBack() {
        atlas.evaluateJavascript("window.dispatchEvent(new Event('atlas-back', {cancelable:true}))") {
            if (it == "true") finish()
        }
    }
    @Deprecated("Used by Android 10–12")
    override fun onBackPressed() = dispatchGameBack()
    override fun onDestroy() { atlas.destroy(); super.onDestroy() }
}
