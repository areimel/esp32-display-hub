# Display Hub for Android

A Capacitor shell around the shared studio (`packages/studio`) running on sample
data. It does not control displays yet.

```sh
pnpm --filter @display-hub/mobile dev   # in a browser
pnpm --filter @display-hub/mobile apk   # android/app/build/outputs/apk/debug/app-debug.apk
```

The APK needs Java 21 and an Android SDK with platform 37.0 (`ANDROID_HOME`, or
`sdk.dir` in `android/local.properties`).

## Missing for real device control

1. An Android `Platform` (`packages/core/src/ports.ts`): sockets to displays and
   mDNS discovery (native plugins), library and token storage, fetching without
   CORS limits, and frame rendering with the studio's renderer.
2. Background running (a foreground service), so playlists keep playing when the
   app is not on screen.
3. `new Hub(platform)` in `src/main.tsx` in place of `createMockApi()`.
