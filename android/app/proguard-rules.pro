# ProGuard rules for KM Studio Store.
# Add project-specific keep rules here if minifyEnabled is turned on for release builds.

-keep class com.getcapacitor.** { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep class com.kmstudio.store.** { *; }
