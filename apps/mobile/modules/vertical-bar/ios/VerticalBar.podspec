Pod::Spec.new do |s|
  s.name           = 'VerticalBar'
  s.version        = '1.0.0'
  s.summary        = 'iOS 27.1 vertical bar support'
  s.description    = 'Routes the trailing vertical bar (iPhone Duo) to the active tab and stack controllers.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
