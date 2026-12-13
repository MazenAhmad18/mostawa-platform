# Android signing key

`mostawa-release.jks` signs the offline/bundled APK (`com.mostawa.bundled`), alias `mostawa`.

The store password is kept in the vault item «Mostawa Android signing key», not in this repo.
Every future APK must be signed with this same key, otherwise Android refuses to install it over
the copy already on a phone and the user has to uninstall first.

The app was signed with a different, lost key up to version 2.0.2, so the 2.1.0 build is the
first one under this key: installing it requires uninstalling the older app.
