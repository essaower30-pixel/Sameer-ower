import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Build / Modification Version identifier - synced with public/version.json
export const APP_BUILD_VERSION = 'v18-20261126-pwa-build-fix';
const ACTIVE_CACHE_NAME = 'workshop-cache-v18-20261126-pwa-build-fix';

if (typeof window !== 'undefined') {
  // Clean up only legacy workshop-cache-* entries when version changes
  try {
    const savedVersion = localStorage.getItem('al_fann_build_version');
    if (savedVersion !== APP_BUILD_VERSION) {
      localStorage.setItem('al_fann_build_version', APP_BUILD_VERSION);
      if ('caches' in window) {
        caches.keys().then((keys) => {
          return Promise.all(
            keys
              .filter((key) => key.startsWith('workshop-cache-') && key !== ACTIVE_CACHE_NAME)
              .map((key) => caches.delete(key))
          );
        }).catch(() => {});
      }
    }
  } catch (e) {
    console.debug('[Cache Manager] Note:', e);
  }

  // Register Service Worker for PWA installability and offline capabilities
  // (public/sw.js skips /@*, /src/*, /node_modules/* in dev mode)
  if ('serviceWorker' in navigator) {
    const registerSW = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          console.debug('ServiceWorker registered:', reg.scope);
          if (navigator.onLine && reg) {
            reg.update().catch(() => {});
          }
        })
        .catch((err) => console.debug('ServiceWorker registration note:', err));
    };

    if (document.readyState === 'complete') {
      registerSW();
    } else {
      window.addEventListener('load', registerSW);
    }

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'OLD_CACHE_PURGED') {
        console.debug('[Cache Manager] Old cache purged:', event.data.cacheName);
      }
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
