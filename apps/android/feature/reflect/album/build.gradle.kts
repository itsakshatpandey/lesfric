plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android { namespace = "dev.lesfric.feature.reflect.album" }

dependencies {
    implementation(project(":core:ui"))
    api(project(":core:network"))
    implementation(libs.activity.compose)
    implementation(libs.compose.icons)
}
