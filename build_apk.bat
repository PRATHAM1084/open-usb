@echo off
echo ============================================
echo   Rufus Android - APK Build Script
echo ============================================
echo.

echo [1/4] Installing dependencies...
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: npm install failed.
    pause
    exit /b 1
)

echo.
echo [2/4] Initializing Capacitor...
call npx -y @capacitor/cli init "Rufus USB" com.rufus.android --web-dir www
if %ERRORLEVEL% NEQ 0 (
    echo WARNING: Capacitor init may have already been done, continuing...
)

echo.
echo [3/4] Adding Android platform...
call npx -y @capacitor/cli add android
if %ERRORLEVEL% NEQ 0 (
    echo WARNING: Android platform may already exist, syncing...
)
call npx -y @capacitor/cli sync android

echo.
echo [4/4] Building Debug APK...
cd android
call gradlew.bat assembleDebug
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Gradle build failed. Make sure Android SDK is installed.
    echo You need: Android SDK, JDK 17+, and ANDROID_HOME set.
    pause
    exit /b 1
)

echo.
echo ============================================
echo   BUILD SUCCESSFUL!
echo   APK location: android\app\build\outputs\apk\debug\app-debug.apk
echo ============================================
pause
