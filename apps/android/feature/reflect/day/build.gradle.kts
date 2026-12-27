plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android { namespace = "dev.lesfric.feature.reflect.day" }

dependencies {
    implementation(project(":core:ui"))
    api(project(":core:network"))
    implementation(libs.navigation.compose)
    implementation(libs.activity.compose)
    implementation(libs.compose.icons)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.lifecycle.runtime.compose)
    testImplementation("junit:junit:4.13.2")
}
