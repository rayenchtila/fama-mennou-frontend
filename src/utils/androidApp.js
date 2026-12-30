// The Android app people can download from the site. For a new version: put the new APK in public/app/ (delete the old one)
// and change the number here. The version is in the file's name because files are cached for 30 days.
export const APP_VERSION = '1.5.1';
export const APK_URL = `/app/FamaMennou-${APP_VERSION}.apk`;

// The Android app shows this same website: inside it, there is nothing to install (and Google Play forbids offering an APK there).
export const insideApp = () => typeof window !== 'undefined' && Boolean(window.__FM_APP__);
