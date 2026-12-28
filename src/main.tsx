import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { isCapacitorNative } from './services/updates';

// Inside the native Android APK, all files are bundled locally in assets/public.
// Unregister any PWA Service Worker & clear WebView caches so installing an APK
// update over an existing version ALWAYS shows the brand-new code immediately.
if (isCapacitorNative() && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then(async (regs) => {
      const hadController = Boolean(navigator.serviceWorker.controller);
      if (regs.length > 0) {
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
      if (hadController && !sessionStorage.getItem('mv_sw_cleared')) {
        sessionStorage.setItem('mv_sw_cleared', '1');
        window.location.reload();
      }
    })
    .catch(() => undefined);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
