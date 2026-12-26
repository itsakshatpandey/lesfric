package dev.lesfric.feature.collect

import android.accessibilityservice.AccessibilityService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import java.util.concurrent.ConcurrentHashMap

/**
 * Notes which site Chrome or Edge is on, and when Chrome is in incognito. Android sends it events
 * from those two apps only.
 */
class BrowserService : AccessibilityService() {
    private val handler = Handler(Looper.getMainLooper())
    private val seen = mutableSetOf<String>()
    /** A look is already on its way. */
    private var waiting = false
    private val look = Runnable {
        waiting = false
        look()
    }

    // Events arrive in bursts: look once, shortly after the first of a burst.
    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        if (waiting) return
        waiting = true
        handler.postDelayed(look, SETTLE_MS)
    }

    override fun onServiceConnected() = Incognito.leave(this, back = false)

    override fun onInterrupt() = Unit

    override fun onDestroy() {
        handler.removeCallbacks(look)
        Incognito.leave(this, back = false)
        super.onDestroy()
    }

    private fun look() {
        val root = rootInActiveWindow ?: return
        val pkg = root.packageName?.toString() ?: return
        if (pkg !in browsers) return
        // The bar hides while scrolling or in full screen: the site is still the last one seen.
        val bar = root.findAccessibilityNodeInfosByViewId("$pkg:id/url_bar").firstOrNull()
        // While it has focus it holds what is being typed.
        val shown = bar?.takeUnless { it.isFocused }
        val site = shown?.takeUnless { it.isShowingHintText }?.let { siteOf(it.text?.toString()) }
        val record = { if (shown != null) record(pkg, site) }
        if (pkg != Incognito.CHROME || Build.VERSION.SDK_INT < 34) {
            record()
            return
        }
        // Chrome marks its incognito windows secure, and Android refuses to capture those. The
        // answer is all that is wanted: a picture that does come back is thrown away unread.
        takeScreenshotOfWindow(
            root.windowId,
            mainExecutor,
            object : TakeScreenshotCallback {
                override fun onSuccess(screenshot: ScreenshotResult) {
                    screenshot.hardwareBuffer.close()
                    Incognito.leave(this@BrowserService, back = true)
                    record()
                }

                override fun onFailure(errorCode: Int) {
                    when (errorCode) {
                        ERROR_TAKE_SCREENSHOT_SECURE_WINDOW -> Incognito.enter(this@BrowserService)
                        ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT ->
                            handler.postDelayed(look, SETTLE_MS)
                    }
                }
            },
        )
    }

    private fun record(pkg: String, site: String?) {
        if (sites[pkg] == site && pkg in seen) return
        seen += pkg
        if (site == null) sites.remove(pkg) else sites[pkg] = site
        LogStore.add(this, "site") {
            put("app", pkg)
            put("site", site ?: "")
        }
    }

    companion object {
        private const val SETTLE_MS = 500L

        val browsers = setOf(Incognito.CHROME, "com.microsoft.emmx")

        /** The last site seen in each browser. */
        val sites = ConcurrentHashMap<String, String>()
    }
}
