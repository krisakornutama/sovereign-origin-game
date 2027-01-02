// sw.js — offline-first service worker for OUTPOST 90 (Sovereign Origin OS, zero dependencies, no build step).
// Precaches the full static app shell on install, then serves same-origin GET requests:
// S15h: navigations and code/style assets (scripts, stylesheets) are network-first with a cache
// fallback, so a reload right after a deploy always runs the new build (no "old cached audio.js"
// reload) while still working offline; other files (seed data, manifest, icons) stay
// stale-while-revalidate and answer instantly from cache.

const CACHE = 'sovereign-origin-os-v1';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/art/house.png',
  './assets/audio/thunder-near.ogg',
  './assets/audio/thunder-roll.ogg',
  './assets/audio/thunder-distant.ogg',
  './assets/audio/rain-bed.ogg',
  './assets/audio/rain-light.ogg',
  './assets/audio/rain-heavy.ogg',
  './assets/audio/rain-storm.ogg',
  './assets/audio/wind-bed.ogg',
  './assets/audio/wind-gust.ogg',
  './assets/audio/siren.ogg',
  './assets/audio/intrusion-siren.ogg',
  './assets/audio/freezer-siren.ogg',
  './assets/audio/piano-bgm.ogg',
  './styles/tokens.css',
  './styles/layout.css',
  './styles/components.css',
  './styles/crisis.css',
  './styles/cyber.css',
  './styles/fx.css',
  './styles/holo.css',
  './styles/title.css',
  './styles/tutorial.css',
  './styles/mood.css',
  './styles/prologue.css',
  './styles/notify.css',
  './styles/polish.css',
  './styles/scenes.css',
  './styles/daylight.css',
  './data/seed/sovereign-origin.seed.json',
  './src/achievements.js',
  './src/ai.js',
  './src/alerts.js',
  './src/audio.js',
  './src/audioSamples.js',
  './src/weatherAudio.js',
  './src/camera.js',
'./src/cameraVision.js',
  './src/cameras.js',
  './src/ui/camLife.js',
  './src/cyber.js',
  './src/cyberImpact.js',
  './src/cyberAi.js',
  './src/cyberSignal.js',
  './src/daylight.js',
  './src/decisionMatrix.js',
  './src/directives.js',
  './src/milestones.js',
  './src/events.js',
  './src/homeEvents.js',
  './src/outpostEvents.js',
  './src/gamepad.js',
  './src/incidentZero.js',
  './src/i18n.js',
  './src/main.js',
  './src/ops.js',
  './src/originStory.js',
  './src/storyState.js',
  './src/storyBeats.js',
  './src/outcomes.js',
  './src/platform.js',
  './src/platformStats.js',
  './src/rulePreview.js',
  './src/rules.js',
  './src/rationale.js',
  './src/saveio.js',
  './src/seed.js',
  './src/settingsPrefs.js',
  './src/scenes/engine.js',
  './src/scenes/effects.js',
  './src/scenes/life.js',
  './src/ui/sceneLayer.js',
  './src/simulation.js',
  './src/state.js',
  './src/store.js',
  './src/util.js',
  './src/version.js',
  './src/visitors.js',
  './src/weather.js',
  './src/difficulty.js',
  './src/tutorial.js',
  './src/ui/about.js',
  './src/ui/ai.js',
  './src/ui/camScene.js',
  './src/ui/camIso.js',
  './src/ui/camActors.js',
  './src/ui/camWalk.js',
  './src/ui/charts.js',
  './src/ui/command.js',
  './src/ui/cyber.js',
  './src/ui/dom.js',
  './src/ui/energy.js',
  './src/ui/farm.js',
  './src/ui/why.js',
  './src/ui/aiReport.js',
  './src/ui/knockDecision.js',
  './src/ui/decisionPopup.js',
  './src/ui/intruderAlert.js',
  './src/ui/situationArt.js',
  './src/ui/lifeOps.js',
  './src/ui/settings.js',
  './src/ui/prologue.js',
  './src/ui/motion.js',
  './src/ui/sentinel.js',
  './src/ui/cyberDepth.js',
  './src/ui/dataviz.js',
  './src/ui/shell.js',
  './src/ui/warRoom.js',
  './src/ui/bootIntro.js',
  './src/ui/title.js',
  './src/returnHook.js',
  './src/ui/tutorial.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const freshFirst = req.mode === 'navigate' || req.destination === 'script' || req.destination === 'style';
      if (freshFirst) {
        // Network-first (S15h): always run the deployed build when online, cached copy when offline.
        try {
          const res = await fetch(req);
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        } catch {
          const cached = await cache.match(req, { ignoreSearch: true });
          if (cached) return cached;
          if (req.mode === 'navigate') {
            const shell = await cache.match('./index.html');
            if (shell) return shell;
          }
          return new Response('', { status: 503, statusText: 'offline' });
        }
      }
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) {
        // Stale-while-revalidate: answer from cache, refresh it in the background.
        fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
          })
          .catch(() => {});
        return cached;
      }
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        return new Response('', { status: 503, statusText: 'offline' });
      }
    })()
  );
});
