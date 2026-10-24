const { withPodfile } = require('expo/config-plugins');

const MARKER = '# withPodsDeploymentTarget';

// Raises any pod target below React Native's minimum iOS version up to that
// minimum. Some pods (e.g. RNCAsyncStorage, RNSVG resource bundles) still
// declare 12.4/13.4, which Xcode 27 rejects as a hard error. ios/ is
// gitignored, so this is injected into the generated Podfile's post_install
// on every prebuild, after react_native_post_install so nothing resets it;
// the marker keeps it from being added twice.
const POST_INSTALL_PATCH = `
    ${MARKER}
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        current = build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current.nil? || Gem::Version.new(current) < Gem::Version.new(min_ios_version_supported)
          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = min_ios_version_supported
        end
      end
    end`;

const withPodsDeploymentTarget = (config) =>
  withPodfile(config, (config) => {
    const podfile = config.modResults;
    if (!podfile.contents.includes(MARKER)) {
      podfile.contents = podfile.contents.replace(
        /react_native_post_install\([\s\S]*?\n\s*\)/,
        (match) => match + POST_INSTALL_PATCH
      );
    }
    return config;
  });

module.exports = withPodsDeploymentTarget;
