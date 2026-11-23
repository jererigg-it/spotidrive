// Config plugin: point the debug signing config at Jerry's personal keystore
// instead of the shared React Native template keystore (whose SHA-1 is public).
// The keystore lives in Apps/Android/keystore/ (gitignored) so `expo prebuild`
// can't wipe it. Its SHA-1 is what's registered for Navigation Connect.
const { withAppBuildGradle } = require('expo/config-plugins');

// Relative to android/app/, where build.gradle resolves file(...) paths.
const KEYSTORE_PATH = '../../keystore/spotidrive-debug.keystore';
const TEMPLATE_LINE = "storeFile file('debug.keystore')";

module.exports = function withDebugKeystore(config) {
  return withAppBuildGradle(config, (cfg) => {
    const gradle = cfg.modResults.contents;
    const replacement = `storeFile file('${KEYSTORE_PATH}')`;

    if (gradle.includes(replacement)) return cfg; // already applied
    if (!gradle.includes(TEMPLATE_LINE)) {
      throw new Error(
        `withDebugKeystore: couldn't find "${TEMPLATE_LINE}" in app/build.gradle. ` +
          'The Expo template has probably changed; update this plugin.'
      );
    }

    cfg.modResults.contents = gradle.replace(TEMPLATE_LINE, replacement);
    return cfg;
  });
};
