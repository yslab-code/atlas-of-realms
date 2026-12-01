package code.yslab.atlas

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import android.window.OnBackInvokedDispatcher
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayInputStream

class AtlasActivity : Activity() {
    private lateinit var atlas: WebView
    private var pendingExportJson: String? = null
    private var lastBackMs = 0L

    private companion object {
        const val REQ_EXPORT = 6101
        const val REQ_IMPORT = 6102
    }

    inner class AtlasBridge {
        @JavascriptInterface
        fun haptic(kind: String) {
            runOnUiThread {
                val flag = when (kind) {
                    "heavy" -> HapticFeedbackConstants.LONG_PRESS
                    "medium" -> HapticFeedbackConstants.VIRTUAL_KEY
                    else -> HapticFeedbackConstants.KEYBOARD_TAP
                }
                atlas.performHapticFeedback(flag)
            }
        }

        @JavascriptInterface
        fun exportSave(filename: String, content: String) {
            runOnUiThread {
                pendingExportJson = content
                val safeName = filename.ifBlank { "atlas-of-realms-save.json" }
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/json"
                    putExtra(Intent.EXTRA_TITLE, safeName)
                }
                @Suppress("DEPRECATION")
                startActivityForResult(intent, REQ_EXPORT)
            }
        }

        @JavascriptInterface
        fun importSave() {
            runOnUiThread {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/plain"))
                }
                @Suppress("DEPRECATION")
                startActivityForResult(intent, REQ_IMPORT)
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        atlas = WebView(this)
        atlas.isHapticFeedbackEnabled = true
        atlas.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false
        }
        atlas.addJavascriptInterface(AtlasBridge(), "AtlasNative")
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
            if (it == "true") {
                val now = System.currentTimeMillis()
                if (now - lastBackMs < 2000L) {
                    finish()
                } else {
                    lastBackMs = now
                    Toast.makeText(this, "再按一次返回退出《万国舆图》", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    @Deprecated("Used by Android SAF file picker")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (resultCode != RESULT_OK) {
            if (requestCode == REQ_EXPORT) pendingExportJson = null
            return
        }
        val uri = data?.data ?: return
        if (requestCode == REQ_EXPORT) {
            val payload = pendingExportJson
            pendingExportJson = null
            if (payload == null) {
                Toast.makeText(this, "本次导出已中断，请在战局中重新导出", Toast.LENGTH_SHORT).show()
            } else {
                try {
                    val stream = requireNotNull(contentResolver.openOutputStream(uri))
                    stream.use { out ->
                        out.write(payload.toByteArray(Charsets.UTF_8))
                    }
                    Toast.makeText(this, "已导出战局存档", Toast.LENGTH_SHORT).show()
                } catch (_: Exception) {
                    Toast.makeText(this, "导出存档写入失败", Toast.LENGTH_SHORT).show()
                }
            }
        } else if (requestCode == REQ_IMPORT) {
            try {
                val raw = contentResolver.openInputStream(uri)?.use { stream ->
                    stream.readBytes().toString(Charsets.UTF_8)
                }
                if (!raw.isNullOrEmpty()) {
                    val quoted = JSONObject.quote(raw)
                    atlas.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('atlas-save-imported', { detail: $quoted }))",
                        null,
                    )
                }
            } catch (_: Exception) {
                Toast.makeText(this, "读取所选存档文件失败", Toast.LENGTH_SHORT).show()
            }
        }
    }
    @Deprecated("Used by Android 10–12")
    override fun onBackPressed() = dispatchGameBack()
    override fun onDestroy() { atlas.destroy(); super.onDestroy() }
}
