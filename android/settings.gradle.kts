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

// Reusable JNI library. The app can opt in with implementation(project(":di2")).
include(":di2")

project(":di2").projectDir = file("../di2/android")
