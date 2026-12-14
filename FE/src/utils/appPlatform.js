export function isCapacitorNative() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

export function isStandalonePwa() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true
  );
}

export function isPatientAppRuntime() {
  return isCapacitorNative() || isStandalonePwa();
}

export function isAndroidBrowser() {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

export const APP_PACKAGE_ID = 'cr.higea.patient';
export const APP_DEEP_LINK_URL = 'higea://open';
export const WEB_REGISTER_URL = 'https://higea-bay.vercel.app/register';
export const APK_DOWNLOAD_PATH =
  'https://github.com/aleexds/Higea/releases/download/v0.1.0-debug/app-debug.apk';

/**
 * Intenta abrir la aplicación nativa de Higea instalada en el dispositivo.
 * En Android usa un Intent URI con fallback seguro a la misma página (evita error en Play Store).
 */
export function triggerOpenHigeaApp() {
  if (typeof window === 'undefined') return;
  const fallbackUrl = `${window.location.origin}/open-app?fallback=1`;
  if (isAndroidBrowser()) {
    const intentUrl = `intent://open#Intent;scheme=higea;package=${APP_PACKAGE_ID};S.browser_fallback_url=${encodeURIComponent(
      fallbackUrl
    )};end`;
    window.location.href = intentUrl;
    return;
  }
  window.location.href = APP_DEEP_LINK_URL;
}
