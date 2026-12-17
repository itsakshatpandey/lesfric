plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android { namespace = "dev.lesfric.feature.identity" }

dependencies {
    implementation(project(":core:ui"))
    implementation(project(":core:network"))
    implementation(libs.datastore.preferences)
}
