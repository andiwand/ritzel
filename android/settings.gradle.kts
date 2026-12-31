pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode = RepositoriesMode.FAIL_ON_PROJECT_REPOS
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "ritzel"

// Plain Kotlin without Android: what the bike says and what its settings mean.
include(":core")

// The app: Bluetooth, files and the screens.
include(":app")
