import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GameApp } from './game/GameApp';
import { RealmSpike } from './spike/RealmSpike';

// ?spike: the single-player walking test from Phases 1–2
const spike = new URLSearchParams(location.search).has('spike');

createRoot(document.getElementById('root')!).render(<StrictMode>{spike ? <RealmSpike /> : <GameApp />}</StrictMode>);
