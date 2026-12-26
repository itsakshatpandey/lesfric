plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android { namespace = "dev.lesfric.feature.collect" }

dependencies {
    implementation(project(":core:ui"))
    api(project(":core:network"))
    implementation(libs.activity.compose)
    implementation(libs.compose.icons)
    implementation(libs.lifecycle.runtime.compose)
    testImplementation("junit:junit:4.13.2")
}
