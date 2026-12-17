package dev.lesfric.app

import android.app.Application

class LesfricApp : Application() {
    val container by lazy { AppContainer(this, BuildConfig.API_URL) }

    override fun onCreate() {
        super.onCreate()
        loadServerAddress(this)
    }
}
