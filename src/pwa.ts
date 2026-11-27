export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    const workerUrl = `${import.meta.env.BASE_URL}sw.js`;
    navigator.serviceWorker.register(workerUrl, { scope: import.meta.env.BASE_URL }).catch((error: unknown) => {
      console.warn('Ubuntu Aid offline support could not be enabled.', error);
    });
  }, { once: true });
}
