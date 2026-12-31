plugins { id("com.android.library") }

// Use the same CMake from PATH for desktop tests and NDK builds.
val cmakeVersion =
    providers
        .exec {
            commandLine("cmake", "--version")
        }
        .standardOutput
        .asText
        .get()
        .lineSequence()
        .first()
        .substringAfter("cmake version ")
        .trim()

android {
    namespace = "at.stefl.ritzel.di2"
    compileSdk { version = release(37) { minorApiLevel = 2 } }
    ndkVersion = "28.2.13676358"
    defaultConfig {
        minSdk = 34
        consumerProguardFiles("consumer-rules.pro")
        externalNativeBuild {
            cmake {
                arguments +=
                    listOf("-DDI2_JNI=ON", "-DBUILD_TESTING=OFF", "-DANDROID_STL=c++_static")
                targets += "ritzel_di2"
            }
        }
    }
    externalNativeBuild {
        cmake {
            path = file("../CMakeLists.txt")
            version = cmakeVersion
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies { testImplementation(libs.junit) }

// Exercise the real JNI boundary in JVM tests, without a phone or emulator.
val host = layout.buildDirectory.dir("host").get().asFile
val ndk = androidComponents.sdkComponents.ndkDirectory
val configureHost =
    tasks.register<Exec>("configureHost") {
        commandLine(
            "cmake",
            "-S",
            "..",
            "-B",
            host,
            "-DDI2_NDK=${ndk.get().asFile}",
            "-DDI2_JNI=ON",
            "-DBUILD_TESTING=OFF",
        )
    }
val buildHost =
    tasks.register<Exec>("buildHost") {
        dependsOn(configureHost)
        commandLine("cmake", "--build", host, "--target", "ritzel_di2")
    }

tasks.withType<Test>().configureEach {
    dependsOn(buildHost)
    inputs.dir(host)
    jvmArgs("--enable-native-access=ALL-UNNAMED")
    systemProperty("java.library.path", host.absolutePath)
}
