const path = require('path');
const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');

exports.default = async function afterPackFuses(context) {
  const exeName = context.packager.appInfo.productFilename + (context.electronPlatformName === 'win32' ? '.exe' : '');
  const exePath = path.join(context.appOutDir, exeName);
  console.log(`🔒 Flipping Electron security fuses on ${exePath}`);
  await flipFuses(exePath, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableCookieEncryption]: true,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true
  });
  console.log('✅ Electron security fuses locked');
};
