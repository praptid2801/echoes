import { lazy, Suspense, useEffect, useState } from 'react';
import { Landing } from './Landing';
import { Toasts } from './ui/Toasts';

// The 3D shared screen is only loaded on the big screen, never on phones.
const HostScreen = lazy(() => import('./host/HostScreen'));
const PhoneApp = lazy(() => import('./phone/PhoneApp'));

function route() {
  const p = location.pathname;
  if (p.startsWith('/host')) return 'host';
  if (p.startsWith('/play') || p.startsWith('/join')) return 'play';
  return 'home';
}

export function go(path: string) {
  history.pushState(null, '', path);
  dispatchEvent(new PopStateEvent('popstate'));
}

export function App() {
  const [r, setR] = useState(route);
  useEffect(() => {
    const on = () => setR(route());
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  return (
    <>
      <Suspense fallback={<div className="center" style={{ height: '100%' }}><p className="dim display">The tide is coming in…</p></div>}>
        {r === 'host' ? <HostScreen /> : r === 'play' ? <PhoneApp /> : <Landing />}
      </Suspense>
      <Toasts />
    </>
  );
}
