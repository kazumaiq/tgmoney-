import '@fontsource/russo-one/cyrillic.css';
import '@fontsource/russo-one/latin.css';
import '@fontsource-variable/manrope/index.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Practice } from './Practice';
import { isRunningInTelegram, initTelegramApp } from './lib/telegram';
const App = React.lazy(() => import('./App'));
const practice =
  import.meta.env.VITE_PRACTICE_ONLY === 'true' ||
  (import.meta.env.VITE_VERCEL_GAME === 'true' && !isRunningInTelegram());
if (practice) initTelegramApp();
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {practice ? (
      <Practice />
    ) : (
      <React.Suspense fallback={<div className="p-8 text-center">CYBER SYNDICATE</div>}>
        <App />
      </React.Suspense>
    )}
  </React.StrictMode>,
);
