plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "code.yslab.atlas"
    compileSdk = 35
    defaultConfig {
        applicationId = "code.yslab.atlas"
        minSdk = 29
        targetSdk = 35
        versionCode = providers.gradleProperty("appVersionCode").orElse("2").get().toInt()
        versionName = "1.0.0"
    }
    signingConfigs {
        val fileName = System.getenv("ATLAS_KEYSTORE")
        if (!fileName.isNullOrBlank()) {
            create("production") {
                storeFile = file(fileName)
                storePassword = System.getenv("ATLAS_STORE_PASSWORD")
                keyAlias = System.getenv("ATLAS_KEY_ALIAS")
                keyPassword = System.getenv("ATLAS_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        debug { applicationIdSuffix = ".debug" }
        release { signingConfig = signingConfigs.findByName("production") }
    }
    sourceSets.getByName("main").assets.srcDir(rootProject.file("dist"))
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

val buildGame by tasks.registering(Exec::class) {
    workingDir = rootProject.projectDir
    inputs.files(rootProject.fileTree("src"), rootProject.fileTree("scripts"), rootProject.file("package-lock.json"),
        rootProject.file("index.html"), rootProject.file("style.css"), rootProject.file("MAP-SOURCES.md"), rootProject.file("tsconfig.json"))
    outputs.dir(rootProject.file("dist"))
    commandLine(if (System.getProperty("os.name").startsWith("Windows")) "npm.cmd" else "npm", "run", "build")
}
tasks.named("preBuild").configure { dependsOn(buildGame) }
dependencies { implementation("androidx.webkit:webkit:1.12.1") }
