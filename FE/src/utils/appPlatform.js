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

export const WEB_REGISTER_URL = 'https://higea-bay.vercel.app/register';
export const APK_DOWNLOAD_PATH = '/downloads/higea-paciente.apk';
