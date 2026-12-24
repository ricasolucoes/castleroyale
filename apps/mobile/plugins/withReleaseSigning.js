// Assina o release com a chave de upload, que fica fora do repositório, e desliga
// HTTP sem TLS. Caminho e senha vêm do ambiente ou de ~/Dev/keystores.
const { withAppBuildGradle, withAndroidManifest } = require('expo/config-plugins');

const SIGNING = `signingConfigs {
        release {
            def keys = System.getProperty('user.home') + '/Dev/keystores/castleroyale-upload'
            def secret = System.getenv('CASTLEROYALE_UPLOAD_PASSWORD')
            def secretFile = file(keys + '.password.txt')
            if (!secret && secretFile.exists()) secret = secretFile.text.trim()
            storeFile file(System.getenv('CASTLEROYALE_UPLOAD_STORE_FILE') ?: keys + '.jks')
            storePassword secret
            keyAlias 'upload'
            keyPassword secret
        }`;

function applySigning(gradle) {
  if (gradle.includes('castleroyale-upload')) return gradle;
  return gradle
    .replace('signingConfigs {', SIGNING)
    .replace(/(\n        release \{\n(?:\s*\/\/[^\n]*\n)*\s*signingConfig )signingConfigs\.debug(\n\s*def enableShrink)/, '$1signingConfigs.release$2');
}

module.exports = (config) => {
  config = withAppBuildGradle(config, (c) => {
    c.modResults.contents = applySigning(c.modResults.contents);
    return c;
  });
  return withAndroidManifest(config, (c) => {
    c.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'false';
    return c;
  });
};
module.exports.applySigning = applySigning;
