package dev.lesfric.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import dev.lesfric.core.ui.LesfricTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as? LesfricApp)?.container ?: AppContainer(this, BuildConfig.API_URL)
        setContent { LesfricTheme { Root(container) } }
    }
}
