package dev.lesfric.app

import android.app.Application
import dev.lesfric.feature.collect.Collect
import dev.lesfric.feature.identity.data.SessionState
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

class LesfricApp : Application() {
    val container by lazy { AppContainer(this, BuildConfig.API_URL) }

    override fun onCreate() {
        super.onCreate()
        loadServerAddress(this)
        // Before any of its services can run: they start in this process without a screen.
        Collect.install(container.baseUrl, container.auth) { container.chronicle.invalidate() }
        // Signing out has to clear what the widgets show.
        MainScope().launch {
            container.auth.state.collect { if (it == SessionState.SignedOut) Widgets.refresh(this@LesfricApp) }
        }
    }
}
