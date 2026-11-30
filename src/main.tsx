import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { AuthGate } from './AuthGate';
import { capturePendingShare } from './share';
import './styles.css';

registerSW({ immediate: true });
// A shared-list link (?share=…) is remembered so it still opens after signing in.
capturePendingShare();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate />
  </StrictMode>,
);
