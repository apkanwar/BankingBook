const { IOSConfig, withAppDelegate, withInfoPlist } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Adopts the UIScene lifecycle, which iOS 27 requires (apps without it are
// killed at launch with a UIKit runtime trap). The Expo 56 template creates the
// window and starts React Native in AppDelegate; this moves that into
// plugins/SceneDelegate.swift. ios/ is gitignored, so on every prebuild it:
//   - copies SceneDelegate.swift into the app target,
//   - declares it in Info.plist's UIApplicationSceneManifest,
//   - patches AppDelegate to keep the launch options instead of building the
//     window itself (SceneDelegate reads them and the factory from there),
//   - makes React Native's root view controller a VerticalBarRootViewController
//     (modules/vertical-bar) so iOS 27.1 can move the tab bar and back buttons
//     into the vertical bar on devices that have one,
//   - limits landscape to the iPhone Duo's open screen (app.json allows every
//     orientation so the open screen can rotate; folded and regular iPhones
//     stay portrait).

const WINDOW_SETUP = `#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif`;

const DELEGATE_EXTENSION_POINT = '  // Extension point for config-plugins\n';

// A plain UIViewController means no Expo react-delegate handler supplied its
// own root (e.g. expo-dev-launcher's); only then swap in ours.
const ROOT_VIEW_CONTROLLER = `
  override func createRootViewController() -> UIViewController {
    let controller = super.createRootViewController()
    return type(of: controller) == UIViewController.self ? VerticalBarRootViewController() : controller
  }
`;

const LINKING_API = '  // Linking API\n';

const SUPPORTED_ORIENTATIONS = `  // Landscape only on the iPhone Duo's open screen (see modules/vertical-bar).
  public override func application(
    _ application: UIApplication,
    supportedInterfaceOrientationsFor window: UIWindow?
  ) -> UIInterfaceOrientationMask {
    super.application(application, supportedInterfaceOrientationsFor: window)
      .intersection(VerticalBarModule.supportedOrientations(for: window))
  }

`;

const withSceneDelegateSource = (config) =>
  IOSConfig.XcodeProjectFile.withBuildSourceFile(config, {
    filePath: 'SceneDelegate.swift',
    contents: fs.readFileSync(path.join(__dirname, 'SceneDelegate.swift'), 'utf8'),
    overwrite: true,
  });

const withSceneManifest = (config) =>
  withInfoPlist(config, (config) => {
    config.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    };
    return config;
  });

const withSceneAppDelegate = (config) =>
  withAppDelegate(config, (config) => {
    let contents = config.modResults.contents;
    if (!contents.includes('VerticalBarRootViewController')) {
      if (!contents.includes(DELEGATE_EXTENSION_POINT)) {
        throw new Error(
          'withSceneDelegate: ReactNativeDelegate extension point not found; the Expo template changed, update plugins/withSceneDelegate.js'
        );
      }
      contents = contents
        .replace('internal import Expo\n', 'internal import Expo\ninternal import VerticalBar\n')
        .replace(DELEGATE_EXTENSION_POINT, DELEGATE_EXTENSION_POINT + ROOT_VIEW_CONTROLLER);
    }
    if (!contents.includes('supportedInterfaceOrientationsFor')) {
      if (!contents.includes(LINKING_API)) {
        throw new Error(
          'withSceneDelegate: AppDelegate "// Linking API" marker not found; the Expo template changed, update plugins/withSceneDelegate.js'
        );
      }
      contents = contents.replace(LINKING_API, SUPPORTED_ORIENTATIONS + LINKING_API);
    }
    if (contents.includes('var launchOptions:')) {
      config.modResults.contents = contents;
      return config;
    }

    if (!contents.includes(WINDOW_SETUP)) {
      // Fail loudly: a silently unpatched AppDelegate crashes at launch.
      throw new Error(
        'withSceneDelegate: AppDelegate window setup not found; the Expo template changed, update plugins/withSceneDelegate.js'
      );
    }
    contents = contents
      .replace(
        'var reactNativeFactory: RCTReactNativeFactory?',
        'var reactNativeFactory: RCTReactNativeFactory?\n  var launchOptions: [UIApplication.LaunchOptionsKey: Any]?'
      )
      .replace(
        WINDOW_SETUP,
        '    // The window is created and React Native started in SceneDelegate.\n    self.launchOptions = launchOptions'
      );
    config.modResults.contents = contents;
    return config;
  });

const withSceneDelegate = (config) =>
  withSceneAppDelegate(withSceneManifest(withSceneDelegateSource(config)));

module.exports = withSceneDelegate;
