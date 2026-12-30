plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

/** Where the API is. The default reaches the computer from the emulator. */
val apiUrl = providers.gradleProperty("apiUrl").getOrElse("http://10.0.2.2:4000/api/v1")

android {
    namespace = "dev.lesfric.app"
    compileSdk = 35
    defaultConfig {
        applicationId = "dev.lesfric"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "API_URL", "\"$apiUrl\"")
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(project(":core:ui"))
    implementation(project(":core:network"))
    implementation(project(":feature:identity"))
    implementation(project(":feature:reflect:commit"))
    implementation(project(":feature:reflect:chronicle"))
    implementation(project(":feature:reflect:connect"))
    implementation(project(":feature:reflect:capture"))
    implementation(project(":feature:reflect:day"))
    implementation(project(":feature:reflect:album"))
    implementation(project(":feature:record"))
    implementation(project(":feature:collect"))
    implementation(project(":feature:reach"))
    implementation(libs.compose.icons)
    implementation(libs.activity.compose)
    implementation(libs.navigation.compose)
    implementation(libs.lifecycle.runtime.compose)
    debugImplementation(libs.compose.tooling)
}
