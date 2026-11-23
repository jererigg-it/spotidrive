// Config plugin: move every module's native (CMake) build folder out of
// node_modules/<lib>/android/.cxx to a short path on Windows.
//
// Why: react-native-worklets (needed by expo-router) compiles sources that sit
// outside its CMake dir, so ninja nests the full source path inside the build
// path. From C:\Coding\SANDBOX\spotidrive\Apps\Android that directory is
// exactly 260 chars, and the ninja bundled with SDK CMake 3.22.1 (1.10.2)
// can't create it, even with Windows long paths enabled:
//   ninja: error: mkdir(CMakeFiles/worklets.dir/C_/Coding/...): No such file or directory
//
// The short staging dir alone isn't enough: react-native-gesture-handler's
// object paths exceed 260 chars from the source location alone. So we also pin
// SDK CMake 4.1.2, whose ninja (1.12.1) is long-path aware (Windows
// LongPathsEnabled is on). Install it via Android Studio → SDK Manager →
// SDK Tools → CMake (show package details).
//
// Hooked in settings.gradle (gradle.beforeProject) because by the time the root
// build.gradle runs, some modules have already been configured and AGP refuses
// late changes ("It is too late to set buildStagingDirectory").
// Only applied on Windows; other platforms keep the default.
const { withSettingsGradle } = require('expo/config-plugins');

const MARKER = '// withShortCxxDir';
const CMAKE_VERSION = '4.1.2';
const BLOCK = `
${MARKER}: short CMake build dirs on Windows (MAX_PATH workaround)
if (System.getProperty('os.name').toLowerCase().contains('windows')) {
  def shortCxxRoot = new File(System.getProperty('user.home'), '.cxx/spotidrive')
  gradle.beforeProject { p ->
    ['com.android.library', 'com.android.application'].each { id ->
      p.plugins.withId(id) {
        def cmake = p.android.externalNativeBuild.cmake
        cmake.buildStagingDirectory = new File(shortCxxRoot, p.name)
        cmake.version = '${CMAKE_VERSION}'
      }
    }
  }
}
`;

module.exports = function withShortCxxDir(config) {
  return withSettingsGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += BLOCK;
    }
    return cfg;
  });
};
