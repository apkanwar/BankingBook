const fs = require('fs');
const path = require('path');
const {
  withAppBuildGradle,
  withProjectBuildGradle,
  withAndroidStyles,
  withDangerousMod,
  AndroidConfig,
} = require('expo/config-plugins');

// Goes with enableMinifyInReleaseBuilds (expo-build-properties in app.json),
// which turns on R8 for release builds.
//
// Expo's build.gradle uses proguard-android.txt, which tells R8 not to
// optimize. Google Play scores an app on that, so use the optimizing one.
const withOptimizingRules = (config) =>
  withAppBuildGradle(config, (cfg) => {
    const from = 'getDefaultProguardFile("proguard-android.txt")';
    const to = 'getDefaultProguardFile("proguard-android-optimize.txt")';
    if (!cfg.modResults.contents.includes(from) && !cfg.modResults.contents.includes(to)) {
      throw new Error('withAndroidR8: build.gradle no longer names its default ProGuard file this way');
    }
    cfg.modResults.contents = cfg.modResults.contents.replace(from, to);
    return cfg;
  });

// The R8 that comes with this Android Gradle plugin (8.12.0) is one whose report
// Google Play can't read; it needs 8.12.19 or later. Drop this once React
// Native moves to a newer Android Gradle plugin.
const R8_VERSION = '8.12.30';
const withFixedR8 = (config) =>
  withProjectBuildGradle(config, (cfg) => {
    const pin = `classpath('com.android.tools:r8:${R8_VERSION}')`;
    const before = "classpath('com.android.tools.build:gradle')";
    if (cfg.modResults.contents.includes(pin)) return cfg;
    if (!cfg.modResults.contents.includes(before)) {
      throw new Error('withAndroidR8: build.gradle no longer lists the Android Gradle plugin this way');
    }
    cfg.modResults.contents = cfg.modResults.contents.replace(before, `${pin}\n    ${before}`);
    return cfg;
  });

// The R8 rules in app.json drop React Native's calls to Window.setStatusBarColor
// and setNavigationBarColor: Android 15 ignores them and Google Play flags them.
// Older phones still use them, so the theme sets the same colours instead: a
// clear status bar, and a clear navigation bar from Android 10, shaded before
// that. (React Native's pop-up theme already clears its own status bar.)
//
// The last rule there says the app is always edge-to-edge, which it is
// (edgeToEdgeEnabled in gradle.properties), so R8 drops React Native's older
// full-screen code and the cutout settings Google Play also flags.
const NAVIGATION_BAR = {
  values: '#801B1B1B',
  'values-v26': '#E6FFFFFF',
  'values-night-v26': '#801B1B1B',
  'values-v29': '#00000000',
  'values-night-v29': '#00000000',
};
const withSystemBarTheme = (config) =>
  withAndroidStyles(config, (cfg) => {
    const colors = {
      'android:statusBarColor': '@android:color/transparent',
      'android:navigationBarColor': '@color/navigation_bar',
    };
    for (const [name, value] of Object.entries(colors)) {
      cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, {
        add: true,
        parent: AndroidConfig.Styles.getAppThemeGroup(),
        name,
        value,
      });
    }
    return cfg;
  });
const withNavigationBarColors = (config) =>
  withDangerousMod(config, [
    'android',
    (cfg) => {
      for (const [folder, color] of Object.entries(NAVIGATION_BAR)) {
        const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res', folder);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(
          path.join(dir, 'navigation_bar.xml'),
          `<resources>\n  <color name="navigation_bar">${color}</color>\n</resources>\n`,
        );
      }
      return cfg;
    },
  ]);

module.exports = (config) =>
  [withOptimizingRules, withFixedR8, withSystemBarTheme, withNavigationBarColors].reduce((c, plugin) => plugin(c), config);
