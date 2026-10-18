import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

class AppBoundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return (
      <main style={{ padding: '3rem', fontFamily: 'system-ui', maxWidth: 600, margin: 'auto' }}>
        <h1>Formbox could not open</h1>
        <p>Reload the application to try again. Saved designs remain in this browser.</p>
        <button onClick={() => window.location.reload()}>Reload Formbox</button>
      </main>
    );
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><AppBoundary><App /></AppBoundary></React.StrictMode>,
);

// Native packages carry their assets locally and do not use browser caches.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !('__TAURI_INTERNALS__' in window)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error: unknown) => {
      console.warn('Offline cache unavailable. Local design saving still works.', error);
    });
  });
}
