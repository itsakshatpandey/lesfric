pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "lesfric"

include(":app")
include(":core:ui")
include(":core:network")
include(":feature:identity")
include(":feature:reflect:commit")
include(":feature:reflect:chronicle")
include(":feature:reflect:connect")
include(":feature:reflect:capture")
include(":feature:reflect:day")
include(":feature:reflect:album")
include(":feature:record")
include(":feature:collect")
include(":feature:reach")
