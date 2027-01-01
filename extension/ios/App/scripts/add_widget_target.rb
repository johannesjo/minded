#!/usr/bin/env ruby
# frozen_string_literal: true

# Wire the MindedWidget WidgetKit extension into App.xcodeproj.
#
# This is the programmatic equivalent of the one manual Xcode step described in
# `MindedWidget/README.md` ("File ▸ New ▸ Target… ▸ Widget Extension"). It exists
# so the widget can be wired in from Linux/CI with the `xcodeproj` gem instead of
# needing a Mac for the initial setup (the path RELEASING.md endorses). The Swift
# sources already live in `MindedWidget/`; this only adds the target that builds
# and embeds them, so TestFlight archives stop shipping the WebView shell *without*
# the companion sun.
#
# Idempotent: re-running once the target exists is a no-op.
#
# Usage:
#   gem install xcodeproj         # one-time (or `bundle add xcodeproj`)
#   ruby extension/ios/App/scripts/add_widget_target.rb
#
# NOTE: authored without a macOS/Xcode build available - like the widget Swift it
# wires in, the first `xcodebuild`/Xcode build is the real verification.

require 'xcodeproj'

WIDGET_NAME = 'MindedWidget'
WIDGET_BUNDLE_SUFFIX = 'widget' # the widget id is the app's bundle id + ".widget"
DEPLOYMENT_TARGET = '16.0'
SOURCE_FILES = %w[
  MindedWidget.swift
  CompanionSun.swift
  SunWidgetPhase.swift
  WidgetSky.swift
  WidgetPrompts.swift
  WidgetSun.swift
  WidgetMoon.swift
  WidgetStars.swift
  WidgetTimeZones.swift
].freeze
# Bundled resources compiled into the .appex (asset catalogs go in the resources
# phase, not the sources phase): the generated prompt-card skies. The sun and moon
# are drawn in SwiftUI, so no disc images ship - Media.xcassets went with the moon
# photograph it existed to hold. Newsreader-Regular.ttf is the app's own serif
# voice for the card's line (registered via UIAppFonts in MindedWidget/Info.plist;
# regenerate with scripts/gen_widget_font.py).
RESOURCE_FILES = %w[Assets.xcassets Newsreader-Regular.ttf].freeze

project_path = File.expand_path(File.join(__dir__, '..', 'App.xcodeproj'))
project = Xcodeproj::Project.open(project_path)

app_target = project.targets.find { |t| t.name == 'App' }
raise 'App target not found in App.xcodeproj' unless app_target

if project.targets.any? { |t| t.name == WIDGET_NAME }
  puts "#{WIDGET_NAME} target already exists - nothing to do."
  exit 0
end

# Derive identity + version settings from the app's own Release config rather than
# hardcoding them, so the widget can't drift from the app (bundle id, team, and the
# $(MARKETING_VERSION)/$(CURRENT_PROJECT_VERSION) its Info.plist reads).
app_release = app_target.build_configurations.find { |c| c.name == 'Release' } ||
              app_target.build_configurations.first
app_settings = app_release.build_settings
app_bundle_id = app_settings['PRODUCT_BUNDLE_IDENTIFIER'] || 'com.minded.app'
widget_bundle_id = "#{app_bundle_id}.#{WIDGET_BUNDLE_SUFFIX}"
development_team = app_settings['DEVELOPMENT_TEAM']
marketing_version = app_settings['MARKETING_VERSION'] || '1.0'
project_version = app_settings['CURRENT_PROJECT_VERSION'] || '1'

# Manual code signing for CI archives. When the workflow passes the App Store
# profile NAMES (IOS_APP_PROFILE_NAME / IOS_WIDGET_PROFILE_NAME), pin both the
# app and widget targets to the shared Apple Distribution cert + their App Store
# profiles - ephemeral runners can't use cloud/automatic signing without leaking
# a fresh certificate every run (see .github/workflows/ios-testflight.yml).
# Absent these (a local run of this script), signing stays Automatic so the
# project still opens and builds in Xcode with a developer's own account.
app_profile_name = ENV['IOS_APP_PROFILE_NAME'].to_s
widget_profile_name = ENV['IOS_WIDGET_PROFILE_NAME'].to_s
manual_signing = !app_profile_name.empty? && !widget_profile_name.empty?

widget_target = project.new_target(
  :app_extension,
  WIDGET_NAME,
  :ios,
  DEPLOYMENT_TARGET,
)

# Group + file references for the existing sources (relative to SOURCE_ROOT = App/).
widget_group = project.main_group.find_subpath(WIDGET_NAME, true)
widget_group.set_source_tree('SOURCE_ROOT')
widget_group.set_path(WIDGET_NAME)

SOURCE_FILES.each do |file_name|
  ref = widget_group.new_reference(file_name)
  widget_target.add_file_references([ref])
end
RESOURCE_FILES.each do |file_name|
  ref = widget_group.new_reference(file_name)
  widget_target.add_resources([ref])
end
widget_group.new_reference('Info.plist') # carried by INFOPLIST_FILE, not compiled

widget_target.build_configurations.each do |config|
  settings = config.build_settings
  settings['PRODUCT_BUNDLE_IDENTIFIER'] = widget_bundle_id
  settings['PRODUCT_NAME'] = '$(TARGET_NAME)'
  settings['INFOPLIST_FILE'] = "#{WIDGET_NAME}/Info.plist"
  settings['IPHONEOS_DEPLOYMENT_TARGET'] = DEPLOYMENT_TARGET
  settings['DEVELOPMENT_TEAM'] = development_team if development_team
  if manual_signing
    settings['CODE_SIGN_STYLE'] = 'Manual'
    settings['CODE_SIGN_IDENTITY'] = 'Apple Distribution'
    settings['PROVISIONING_PROFILE_SPECIFIER'] = widget_profile_name
  else
    settings['CODE_SIGN_STYLE'] = 'Automatic'
  end
  settings['SWIFT_VERSION'] = '5.0'
  settings['TARGETED_DEVICE_FAMILY'] = '1,2'
  settings['GENERATE_INFOPLIST_FILE'] = 'NO'
  settings['SKIP_INSTALL'] = 'YES' # required so the extension is embedded, not installed standalone
  settings['MARKETING_VERSION'] = marketing_version
  settings['CURRENT_PROJECT_VERSION'] = project_version
  settings['LD_RUNPATH_SEARCH_PATHS'] = [
    '$(inherited)',
    '@executable_path/Frameworks',
    '@executable_path/../../Frameworks',
  ]
end

# Embed the built .appex into the app and make the app build it first.
app_target.add_dependency(widget_target)

embed_phase = app_target.build_phases.find do |phase|
  phase.is_a?(Xcodeproj::Project::Object::PBXCopyFilesBuildPhase) &&
    phase.symbol_dst_subfolder_spec == :plug_ins
end
embed_phase ||= begin
  phase = app_target.new_copy_files_build_phase('Embed App Extensions')
  phase.symbol_dst_subfolder_spec = :plug_ins
  phase
end

build_file = embed_phase.add_file_reference(widget_target.product_reference, true)
build_file.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }

# The app target is checked in as Automatic signing (so Xcode opens cleanly for
# local dev). Flip its Release config to the same manual identity as the widget
# for the CI archive - both targets must resolve a distribution profile or the
# archive fails. Guarded by manual_signing so local runs leave the project alone.
if manual_signing
  app_release.build_settings['CODE_SIGN_STYLE'] = 'Manual'
  app_release.build_settings['CODE_SIGN_IDENTITY'] = 'Apple Distribution'
  app_release.build_settings['PROVISIONING_PROFILE_SPECIFIER'] = app_profile_name
end

project.save
puts "Added #{WIDGET_NAME} app-extension target and embedded it into App."
puts 'Next: open App.xcworkspace in Xcode (or run the iOS build) to verify it compiles.'
