/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'share',
  name: 'share',
  displayName: config.name,
  bundleIdentifier: `${config.ios.bundleIdentifier}.ShareExtension`,
  deploymentTarget: '16.4',
  frameworks: ['SwiftUI'],
  entitlements: {
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
    'keychain-access-groups': config.ios.entitlements['keychain-access-groups'],
  },
})
