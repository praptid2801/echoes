import { go } from './App';

export function Landing() {
  return (
    <main className="landing">
      <div className="landing-sky" aria-hidden />
      <section className="landing-card glass">
        <p className="dim small" style={{ letterSpacing: '.3em', textTransform: 'uppercase' }}>A shared-screen game for 3–5 Drifters</p>
        <h1 className="landing-title">Echoes</h1>
        <p className="landing-tag display">Collect Echoes, restore the planet.</p>
        <p className="dim">
          A meteor struck the moon and the tides rose. Two realms remain: the Dreaming Forest and the Drowned Kingdom,
          bound by a fading Heart. Gather Echoes, restore the world, and keep your secret.
        </p>
        <div className="landing-choices">
          <button className="btn" onClick={() => go('/host')}>
            Host on this screen
            <span className="sub">Laptop or TV: everyone can see it</span>
          </button>
          <button className="btn sea" onClick={() => go('/play')}>
            Join with my phone
            <span className="sub">Your private controller</span>
          </button>
        </div>
      </section>
      <style>{`
        .landing { min-height: 100%; display: grid; place-items: center; padding: 24px; position: relative; overflow: hidden; }
        .landing-sky { position: absolute; inset: 0; background:
          radial-gradient(600px 300px at 20% 110%, rgba(47,158,106,.35), transparent 70%),
          radial-gradient(700px 320px at 85% 110%, rgba(28,143,176,.4), transparent 70%),
          radial-gradient(240px 240px at 70% 18%, rgba(233,213,255,.35), transparent 70%); }
        .landing-card { position: relative; max-width: 640px; padding: 40px 34px; text-align: center; display: flex; flex-direction: column; gap: 18px; }
        .landing-title { font-size: clamp(2.2rem, 6vw, 3.6rem); line-height: 1.05; background: linear-gradient(90deg,#fff,#e9d5ff,#6fe7ff,#7dffb5,#fff); background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: shimmer 9s linear infinite; }
        .landing-tag { font-size: 1.25rem; margin: -6px 0 0; color: var(--heart); }
        .landing-choices { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 8px; }
        .landing-choices .btn { border-radius: 20px; padding: 18px; display: flex; flex-direction: column; gap: 4px; }
        .landing-choices .sub { font-weight: 500; font-size: .82rem; opacity: .85; }
        @media (max-width: 560px) { .landing-tag { font-size: 1.25rem; margin: -6px 0 0; color: var(--heart); }
        .landing-choices { grid-template-columns: 1fr; } .landing-card { padding: 28px 20px; } }
      `}</style>
    </main>
  );
}
