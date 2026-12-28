# KM Studio Store — Hosted APKs

Upload your signed Android APK files inside this folder using the structure:

```
apks/<app-id>/<file-name>.apk
```

For example:

```
apks/folio-notes/folio-notes-1.2.0.apk
```

Each APK uploaded here on the `main` branch is automatically served over HTTPS at:

```
https://raw.githubusercontent.com/kmdevlopepr/StudioStore/main/apks/<app-id>/<file-name>.apk
```

In **Admin Studio → Upload Android APK**, click **Use GitHub folder URL** to fill this direct HTTPS download link automatically.
