plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "dev.lesfric.feature.reach"
    // The browser extension's fill.js, so that the app fills forms the same way.
    sourceSets.getByName("main").assets.srcDir("../../../extension")
}

dependencies {
    implementation(project(":core:ui"))
    api(project(":core:network"))
    implementation(libs.activity.compose)
    implementation(libs.compose.icons)
    implementation(libs.lifecycle.runtime.compose)
    testImplementation("junit:junit:4.13.2")
}
