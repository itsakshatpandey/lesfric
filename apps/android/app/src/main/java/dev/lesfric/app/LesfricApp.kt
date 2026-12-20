package dev.lesfric.app

import android.app.Application
import dev.lesfric.feature.identity.data.SessionState
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

class LesfricApp : Application() {
    val container by lazy { AppContainer(this, BuildConfig.API_URL) }

    override fun onCreate() {
        super.onCreate()
        loadServerAddress(this)
        // Signing out has to clear what the widgets show.
        MainScope().launch {
            container.auth.state.collect { if (it == SessionState.SignedOut) Widgets.refresh(this@LesfricApp) }
        }
    }
}
