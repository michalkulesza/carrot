const { withXcodeProjectBeta } = require('@bacons/apple-targets/build/with-bacons-xcode')

const SHARE_EXTENSION_TARGET = 'share'

const withShareExtensionApiUrl = (config) =>
  withXcodeProjectBeta(config, (config) => {
    const apiUrl = process.env.EXPO_PUBLIC_API_URL

    if (!apiUrl) {
      throw new Error('EXPO_PUBLIC_API_URL must be set at prebuild time for the share extension')
    }

    const project = config.modResults
    const target = project.rootObject.props.targets.find((item) => item.props.name === SHARE_EXTENSION_TARGET)

    if (!target) {
      throw new Error(`Missing ${SHARE_EXTENSION_TARGET} target`)
    }

    for (const configuration of target.props.buildConfigurationList.props.buildConfigurations) {
      configuration.props.buildSettings.CARROT_API_URL = apiUrl
      configuration.props.buildSettings.CARROT_APP_SCHEME = config.scheme
    }

    return config
  })

module.exports = withShareExtensionApiUrl
