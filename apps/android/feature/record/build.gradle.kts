plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android { namespace = "dev.lesfric.feature.record" }

// The note editor is the web app's, built into this module's assets.
tasks.named("preBuild") {
    doFirst {
        check(file("src/main/assets/editor.js").exists()) {
            "The note editor isn't built. Run: pnpm --filter ./apps/web build:android-editor"
        }
    }
}

dependencies {
    implementation(project(":core:ui"))
    api(project(":core:network"))
    implementation(libs.activity.compose)
    implementation(libs.compose.icons)
    implementation(libs.lifecycle.runtime.compose)
}
