import { mountPosterArtwork, radarPoint } from './poster-art.js?v=44-poster-link';
import { openPlayerModel } from './models/stage.js?v=48-pan';

import {throwIfAborted} from './models/loading.js?v=37-mobile-fixes';

const sources = {
  player: 'https://www.mlssoccer.com/players/lionel-messi/',
  barcelona: 'https://www.fcbarcelona.com/en/ficha/2214377/leo-messi',
  paris: 'https://www.psg.fr/content/la-photo-du-jour-du-paris-saint-germain-3-juin-2023',
  miami: 'https://www.intermiamicf.com/club/about',
  debut: 'https://www.fcbarcelona.com/en/football/first-team/news/1655354/15-years-since-lionel-messis-first-official-goal',
  uclFinal: 'https://www.uefa.com/uefachampionsleague/news/01d9-0e723dd3eb57-c7e9dd3389f1-1000--stylish-barcelona-take-united-s-crown/',
  worldCupFinal: 'https://www.fifa.com/en/tournaments/mens/worldcup/articles/argentina-france-2022-final-greatest-games',
  awards: 'https://www.fifa.com/en/tournaments/mens/worldcup/qatar2022/articles/world-cup-2022-qatar-the-stats-behind-argentina-triumph',
  final: 'https://www.fifatrainingcentre.com/media/native/world-cup-2022/report_128083.pdf#page=51',
  caseStudy: 'https://www.fifatrainingcentre.com/en/fwc2022/physical-analysis/using-case-studies-to-reveal-the-reasons-why-various-tactical-roles-exert-themselves-physically-during-world-cup-matches.php'
};

const clubs = [
  { name: 'FC Barcelona', short: 'FC Barcelona', years: '2004–21', league: 'La Liga', source: sources.barcelona },
  { name: 'Paris Saint-Germain', short: 'Paris SG', years: '2021–23', league: 'Ligue 1', source: sources.paris },
  { name: 'Inter Miami CF', short: 'Inter Miami CF', years: 'Since 2023', league: 'MLS', source: sources.miami }
];

const goals = [
  { date: '01 MAY 2005', opponent: 'vs Albacete', note: 'First senior goal', source: sources.debut },
  { date: '27 MAY 2009', opponent: 'vs Man United', note: '70′ · UCL final header', source: sources.uclFinal },
  { date: '18 DEC 2022', opponent: 'vs France', note: '108′ · World Cup final', source: sources.worldCupFinal }
];

const scoring = [
  { value: '474', label: 'La Liga goals', detail: 'All-time top scorer' },
  { value: '7', label: 'Qatar 2022 goals', detail: '2 in the final' }
];

const axes = [
  { label: ['Attempts', 'at goal'], full: [180, 16], small: [95, 15], anchor: 'middle' },
  { label: ['Crosses'], full: [255, 62], small: [136, 36], anchor: 'start' },
  { label: ['Line', 'breaks'], full: [281, 126], small: [145, 71], anchor: 'start' },
  { label: ['Pass', 'accuracy'], full: [255, 204], small: [132, 108], anchor: 'start' },
  { label: ['Duels'], full: [180, 243], small: [95, 135], anchor: 'middle' },
  { label: ['Aerial', 'duels'], full: [105, 204], small: [59, 108], anchor: 'end' },
  { label: ['Distance', 'covered'], full: [79, 126], small: [46, 71], anchor: 'end' },
  { label: ['High-speed runs', '>20 km/h'], full: [105, 50], small: [59, 24], anchor: 'end',
    smallLabel: ['High-speed', 'runs', '>20 km/h'] }
];

// Illustrative comparison scores, independent of the sourced match and career facts.
const comparisons = [
  { id: 'all', name: 'All players', scores: [44, 43, 49, 74, 55, 43, 68, 64] },
  { id: 'forwards', name: 'Forwards', scores: [72, 54, 60, 78, 66, 57, 75, 72] },
  { id: 'player', name: 'Messi', scores: [92, 47, 88, 89, 73, 34, 56, 48] }
];

function radarMarkup() {
  const plot = { x: 180, y: 132, radius: 90 };
  const centre = `${plot.x},${plot.y}`;
  const point = (index, value) => radarPoint(index, value, plot, axes.length);
  const rings = [25, 50, 75, 100].map(value => {
    const points = axes.map((_, index) => point(index, value).join(',')).join(' ');
    return `<polygon class="poster-radar-ring" points="${points}"/>`;
  }).join('');
  const spokes = axes.map((_, index) => {
    const [x, y] = point(index, 100);
    return `<polyline class="poster-radar-spoke" points="${centre} ${x},${y}"/>`;
  }).join('');
  const labels = axes.map(({ label, full: [x, y], anchor }) => {
    const lines = label.map((line, index) => `<tspan x="${x}" dy="${index ? 14 : 0}">${line}</tspan>`).join('');
    return `<text x="${x}" y="${y}" text-anchor="${anchor}">${lines}</text>`;
  }).join('');
  const series = comparisons.map(({ id, name, scores }) => {
    const positions = scores.map((score, index) => point(index, score));
    const dots = positions.map(([x,y], index) => `<circle cx="${x}" cy="${y}" r="3">
      <title>${name} · ${axes[index].label.join(' ')} · ${scores[index]}/100 (example)</title>
    </circle>`).join('');
    return `<g class="poster-series ${id}" data-radar-series="${id}">
      <polygon points="${positions.map(point => point.join(',')).join(' ')}"/>${dots}
    </g>`;
  }).join('');
  const legend = [...comparisons].reverse().map(({ id, name }) =>
    `<button class="poster-legend-item ${id}" type="button" aria-pressed="true" data-radar-toggle="${id}"><i aria-hidden="true"></i>${name}</button>`
  ).join('');
  return `<svg class="poster-radar-chart" viewBox="0 0 360 258" role="img"
      aria-labelledby="poster-radar-title poster-radar-description">
    <title id="poster-radar-title">Eight-axis performance radar</title>
    <desc id="poster-radar-description">Example scores from 0 to 100 for Messi, forwards and all players. The legend toggles each profile.</desc>
    ${rings}${spokes}${series}${labels}
  </svg>
  <div class="poster-legend" aria-label="Compare player profiles" role="group">${legend}</div>`;
}

function posterMarkup(modelLabel) {
  const clubList = clubs.map(({ name, years, league, source }) =>
    `<li><a href="${source}" target="_blank" rel="noopener noreferrer">${name}</a><span>${years} · ${league}</span></li>`
  ).join('');
  const goalList = goals.map(({ date, opponent, note, source }) =>
    `<li><a href="${source}" target="_blank" rel="noopener noreferrer">${date} · ${opponent}</a><span>${note}</span></li>`
  ).join('');
  return `<article class="poster-art" aria-labelledby="poster-player-name">
    <canvas class="poster-arena" aria-hidden="true"></canvas>
    <canvas class="poster-actor" aria-hidden="true"></canvas>
    <canvas class="poster-ink" aria-hidden="true"></canvas>
    <div class="sr-only">
      <h1 id="poster-player-name">Lionel Messi</h1>
      <p>Own the Stage. Argentina · Forward · Left foot. Sample model: ${modelLabel}.</p>
      <p>${scoring.map(({ value, label, detail }) => `${value} ${label}. ${detail}.`).join(' ')}</p>
      <p>2022 FIFA World Cup champion. 2014 and 2022 FIFA World Cup Golden Ball.</p>
    </div>

    <div class="poster-model" data-avatar-state="loading">
      <div class="poster-model-canvas"></div>
      <div class="poster-model-status">
        <span role="status" data-avatar-status>Loading ${modelLabel}…</span>
        <progress max="100" value="0" aria-label="Loading ${modelLabel}"></progress>
        <button type="button" data-avatar-retry hidden>Retry</button>
      </div>
    </div>
    <button class="poster-link" type="button" data-open-poster-panel="record" aria-haspopup="dialog"
      aria-label="Career highlights and sources" title="Career highlights"></button>
    <button class="poster-link" type="button" data-open-poster-panel="radar" aria-haspopup="dialog"
      aria-label="Performance radar" title="Performance radar"></button>
    <div class="poster-shutter" aria-hidden="true"></div>
  </article>

  <dialog class="poster-panel" data-poster-panel="radar" aria-labelledby="poster-performance-title">
    <header class="poster-panel-head">
      <div><h2 id="poster-performance-title">Performance radar</h2><p>Illustrative scores · 0–100</p></div>
      <form method="dialog"><button class="poster-panel-close" aria-label="Close performance radar" autofocus>×</button></form>
    </header>
    ${radarMarkup()}
    <p class="poster-panel-note">High-speed runs combine the 20–25 and 25+ km/h bands.</p>
  </dialog>

  <dialog class="poster-panel" data-poster-panel="record" aria-labelledby="poster-honours">
    <header class="poster-panel-head">
      <div><h2 id="poster-honours">Career highlights</h2><p>Lionel Messi</p></div>
      <form method="dialog"><button class="poster-panel-close" aria-label="Close career highlights" autofocus>×</button></form>
    </header>
    <p class="poster-record-intro"><strong>2022 FIFA World Cup champion</strong><br>World Cup Golden Ball in 2014 and 2022</p>
    <div class="poster-history">
      <section><h3>Club career</h3><ul>${clubList}</ul></section>
      <section><h3>Signature goals</h3><ul>${goalList}</ul></section>
    </div>
    <div class="poster-final">
      <h3>2022 final <span>Argentina vs France</span></h3>
      <dl class="poster-final-stats">
        <div><dt>Goals</dt><dd>2</dd></div>
        <div><dt>Top speed</dt><dd>28.7 <small>km/h</small></dd></div>
        <div><dt>Distance</dt><dd>12.11 <small>km</small></dd></div>
      </dl>
    </div>
    <div class="poster-signature">
      <strong>3×</strong>
      <div><h3>Ball progressions</h3><p>vs role average · Qatar 2022</p></div>
    </div>
    <div class="poster-sources">
      <h3>Sources</h3>
      <ul>
        <li><a href="${sources.player}" target="_blank" rel="noopener noreferrer">MLS player profile</a></li>
        <li><a href="${sources.barcelona}" target="_blank" rel="noopener noreferrer">FC Barcelona scoring records</a></li>
        <li><a href="${sources.awards}" target="_blank" rel="noopener noreferrer">FIFA honours</a></li>
        <li><a href="${sources.final}" target="_blank" rel="noopener noreferrer">FIFA final match report</a></li>
        <li><a href="${sources.caseStudy}" target="_blank" rel="noopener noreferrer">FIFA role analysis</a></li>
      </ul>
    </div>
  </dialog>

  <dialog class="poster-panel poster-capture-panel" data-poster-panel="capture" aria-labelledby="poster-capture-title">
    <header class="poster-panel-head">
      <h2 id="poster-capture-title" tabindex="-1" autofocus>Poster captured</h2>
      <button type="button" class="poster-panel-close" data-close-capture aria-label="Close preview">×</button>
    </header>
    <button type="button" class="poster-shot-preview" data-zoom-capture aria-label="View poster full screen">
      <img alt="Captured Lionel Messi poster with a QR code linking to his 3D model">
      <span aria-hidden="true">Full screen <b>⤢</b></span>
    </button>
    <footer class="poster-shot-actions">
      <button type="button" data-retake>Retake</button>
      <a data-download-capture download="Lionel-Messi-Digital-Poster.png">Download PNG</a>
    </footer>
  </dialog>`;
}

function mountCapture(screen, artwork, signal) {
  const trigger = screen.querySelector('[data-capture-poster]');
  const status = screen.querySelector('[data-capture-status]');
  const flash = screen.querySelector('.poster-shutter');
  const dialog = screen.querySelector('[data-poster-panel="capture"]');
  const preview = dialog.querySelector('[data-zoom-capture]');
  const previewImage = preview.querySelector('img');
  const download = dialog.querySelector('[data-download-capture]');
  const close = dialog.querySelector('[data-close-capture]');
  const events = { signal };
  let imageUrl;

  function setFullscreen(fullscreen) {
    dialog.toggleAttribute('data-fullscreen', fullscreen);
    preview.setAttribute('aria-label', fullscreen ? 'Back to preview' : 'View poster full screen');
    close.setAttribute('aria-label', fullscreen ? 'Back to preview' : 'Close preview');
    close.textContent = fullscreen ? '←' : '×';
  }

  trigger.addEventListener('click', async () => {
    trigger.disabled = true;
    trigger.setAttribute('aria-busy', 'true');
    status.textContent = '';
    try {
      const shot = artwork.capture();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        flash.animate([{ opacity: .70 }, { opacity: 0 }], { duration: 185, easing: 'ease-out' });
      }
      const blob = await shot;
      if (signal.aborted) return;
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageUrl = URL.createObjectURL(blob);
      previewImage.src = imageUrl;
      download.href = imageUrl;
      dialog.showModal();
    } catch (error) {
      if (signal.aborted) return;
      status.textContent = 'Could not capture the poster. Try again.';
      console.warn('Could not capture the poster', error);
    } finally {
      if (!signal.aborted) {
        trigger.disabled = false;
        trigger.removeAttribute('aria-busy');
      }
    }
  }, events);

  preview.addEventListener('click', () => setFullscreen(!dialog.hasAttribute('data-fullscreen')), events);
  close.addEventListener('click', () => {
    if (dialog.hasAttribute('data-fullscreen')) setFullscreen(false);
    else dialog.close();
  }, events);
  dialog.querySelector('[data-retake]').addEventListener('click', () => dialog.close(), events);
  dialog.addEventListener('cancel', event => {
    if (dialog.hasAttribute('data-fullscreen')) {
      event.preventDefault();
      setFullscreen(false);
    }
  }, events);
  dialog.addEventListener('close', () => {
    setFullscreen(false);
    trigger.focus({ preventScroll: true });
  }, events);
  signal.addEventListener('abort', () => { if (imageUrl) URL.revokeObjectURL(imageUrl); }, { once: true });
  return trigger;
}

export function mountPlayerPoster(screen, signal, modelView = {}) {
  const labels = {ply: '3DGS', scan: 'Raw Mesh', avatar: 'Standardized Avatar'};
  const key = Object.hasOwn(labels, modelView.key) ? modelView.key : 'avatar';
  const modelLabel = labels[key];
  const appearance = key !== 'ply' && ['white','wireframe'].includes(modelView.appearance) ? modelView.appearance : 'default';
  screen.querySelector('.poster-content').innerHTML = posterMarkup(modelLabel);
  const events = { signal };
  const artwork = mountPosterArtwork(screen, {
    playerId: 'lionel-messi', clubs, goals, axes, scoring, modelLabel,
    scores: comparisons.find(profile => profile.id === 'player').scores
  }, signal);
  const capture = mountCapture(screen, artwork, signal);
  for (const button of screen.querySelectorAll('[data-open-poster-panel]')) {
    const panel = screen.querySelector(`[data-poster-panel="${button.dataset.openPosterPanel}"]`);
    button.addEventListener('click', () => panel.showModal(), events);
  }
  for (const button of screen.querySelectorAll('[data-radar-toggle]')) {
    const profile = screen.querySelector(`[data-radar-series="${button.dataset.radarToggle}"]`);
    button.addEventListener('click', () => {
      const visible = button.getAttribute('aria-pressed') === 'false';
      button.setAttribute('aria-pressed', String(visible));
      profile.classList.toggle('is-off', !visible);
    }, events);
  }

  const model = screen.querySelector('.poster-model');
  const canvasSlot = model.querySelector('.poster-model-canvas');
  const status = model.querySelector('[data-avatar-status]');
  const progress = model.querySelector('progress');
  const retry = model.querySelector('[data-avatar-retry]');
  let loadSession;
  signal.addEventListener('abort', () => loadSession?.abort(), { once: true });

  async function loadModel() {
    loadSession?.abort();
    const session = loadSession = new AbortController();
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', modelLabel + '. Drag with one finger or the left mouse button to rotate. Use two fingers or the right mouse button to pan. Pinch to zoom.');
    canvasSlot.replaceChildren(canvas);
    model.dataset.avatarState = 'loading';
    status.textContent = 'Loading ' + modelLabel + '…';
    progress.value = 0;
    progress.hidden = false;
    retry.hidden = true;
    capture.disabled = true;
    try {
      const viewer = await openPlayerModel(canvas, key, session.signal, () => artwork.paintActor(canvas), {
        presentation: 'poster',
        appearance,
        getFraming: artwork.getFraming,
        onProgress(loaded, total) {
          if (!session.signal.aborted) progress.value = Math.min(99, loaded / total * 100);
        }
      });
      throwIfAborted(session.signal);
      canvas.tabIndex = 0;
      canvas.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        viewer.rotate(event.key === 'ArrowLeft' ? -.15 : .15);
      }, { signal: session.signal });
      model.dataset.avatarState = 'ready';
      progress.value = 100;
      await artwork.resourceReady;
      if (!session.signal.aborted) capture.disabled = false;
    } catch (error) {
      if (session.signal.aborted) return;
      session.abort();
      canvasSlot.replaceChildren();
      model.dataset.avatarState = 'error';
      status.textContent = '3D preview unavailable';
      progress.hidden = true;
      retry.hidden = false;
      console.warn('Could not load poster model', error);
    }
  }
  retry.addEventListener('click', loadModel, events);
  loadModel();
}
