const modes = [
  {key:'scan', name:'Raw Mesh'}, {key:'avatar', name:'Transferred Mesh'}, {key:'ply', name:'3D Gaussian Splatting'}
];

export function mountStage(screen, lifetime) {
  const stage = screen.querySelector('#model-stage');
  const panel = screen.querySelector('.model-information');
  const buttons = [...screen.querySelectorAll('[role=tab]')];
  const appearanceControls = screen.querySelector('.model-appearance');
  const appearanceButtons = [...screen.querySelectorAll('.model-appearance [data-appearance]')];
  const lightButton = appearanceControls?.querySelector('[data-environment-light]');
  const fields = Object.fromEntries([...panel.querySelectorAll('[data-field]')].map(el => [el.dataset.field, el]));
  let session, current, viewer, zoom = 1;
  let appearance = 'default';
  let environmentLight = lightButton?.getAttribute('aria-pressed') === 'true';
  const setZoom = value => {
    zoom = value;
    const text = Math.round(value * 100) + '%';
    if (fields.zoom.textContent !== text) fields.zoom.textContent = text;
  };
  function sizeStage() {
    const overlap = stage.getBoundingClientRect().bottom - panel.getBoundingClientRect().top;
    screen.style.setProperty('--info-overlap', Math.max(0, overlap + 6) + 'px');
  }
  const size = new ResizeObserver(sizeStage);
  size.observe(stage); size.observe(panel); sizeStage();
  lifetime.addEventListener('abort', () => { session?.abort(); size.disconnect(); }, {once:true});

  async function select(index) {
    if (current === index && !session?.signal.aborted) return;
    current = index;
    session?.abort();
    viewer = null;
    session = new AbortController();
    const {signal} = session;
    const mode = modes[index];
    const isSplat = mode.key === 'ply';
    if (appearanceControls) {
      appearanceControls.hidden = isSplat;
      appearanceControls.disabled = true;
    }
    buttons.forEach((btn, i) => {
      btn.classList.toggle('active', i === index);
      btn.setAttribute('aria-selected', String(i === index));
      btn.tabIndex = i === index ? 0 : -1;
    });
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', mode.name);
    stage.replaceChildren(canvas);
    fields.view.textContent = mode.name;
    fields.asset.textContent = '—';
    fields.metric.textContent = isSplat ? 'Gaussians' : 'Triangles';
    fields.count.textContent = '—';
    fields.status.textContent = 'Loading model…';
    stage.setAttribute('aria-busy','true');
    setZoom(1);
    try {
      const lib = isSplat ? await import('./splat.js') : await import('./mesh.js?v=4');
      signal.throwIfAborted();
      const reportZoom = value => { if (!signal.aborted) setZoom(value); };
      const result = isSplat
        ? await lib.openSplat(canvas,signal,reportZoom)
        : await lib.openMesh(canvas,mode.key,signal,reportZoom,{appearance, environmentLight});
      signal.throwIfAborted();
      if (!isSplat && appearanceControls) {
        appearanceControls.disabled = false;
      }
      viewer = result;
      fields.asset.textContent = result.file;
      fields.metric.textContent = result.metric;
      fields.count.textContent = result.count.toLocaleString('en-US');
      fields.status.textContent = 'Player scan · 627233654';
      stage.setAttribute('aria-busy','false');
    } catch (err) {
      if (signal.aborted) return;
      session.abort();
      stage.replaceChildren();
      stage.setAttribute('aria-busy','false');
      fields.status.textContent = 'Could not load 3D. Tap the active tab to retry.';
      console.error('Model load failed', err);
    }
  }
  const events = {signal:lifetime};
  function setEnvironmentLight(enabled) {
    if (enabled === environmentLight || !viewer?.setEnvironmentLight) return;
    viewer.setEnvironmentLight(enabled);
    environmentLight = enabled;
    lightButton?.setAttribute('aria-pressed', String(enabled));
  }
  for (const button of appearanceButtons) {
    button.addEventListener('click', () => {
      const next = button.dataset.appearance;
      if (!viewer?.setAppearance) return;
      if (next === 'default') setEnvironmentLight(false);
      if (next === appearance) return;
      viewer.setAppearance(next);
      appearance = next;
      for (const control of appearanceButtons) {
        control.setAttribute('aria-pressed', String(control === button));
      }
    }, events);
  }
  lightButton?.addEventListener('click', () => setEnvironmentLight(!environmentLight), events);
  buttons.forEach((btn, i) => {
    btn.addEventListener('click', () => select(i), events);
    btn.addEventListener('keydown', e => {
      const next = {ArrowRight:(i + 1) % 3, ArrowLeft:(i + 2) % 3, Home:0, End:2}[e.key];
      if (next !== undefined) { e.preventDefault(); buttons[next].focus(); select(next); }
    }, events);
  });
  panel.querySelector('.model-reset').addEventListener('click', () => viewer?.reset(), events);
  const toggleZoom = () => viewer?.zoom(zoom > 1.1 ? 1 : 1.45);
  stage.addEventListener('dblclick', e => { if (!e.sourceCapabilities?.firesTouchEvents) toggleZoom(); }, events);
  // Count only completed stationary single-finger taps, never a pinch or drag.
  const fingers = new Set();
  let tap, previous;
  stage.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    fingers.add(e.pointerId);
    if (fingers.size > 1) { tap = previous = null; return; }
    tap = {x:e.clientX, y:e.clientY, t:e.timeStamp};
  }, events);
  stage.addEventListener('pointermove', e => {
    if (tap && Math.hypot(e.clientX-tap.x, e.clientY-tap.y)>10) tap = previous = null;
  }, events);
  stage.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); tap = previous = null; }, events);
  stage.addEventListener('pointerup', e => {
    if (!fingers.delete(e.pointerId) || !tap) return;
    if (e.timeStamp - tap.t < 300) {
      if (previous && tap.t-previous.t < 350 && Math.hypot(tap.x-previous.x,tap.y-previous.y)<25) {
        toggleZoom(); previous = null;
      } else previous = tap;
    }
    tap = null;
  }, events);
  stage.addEventListener('keydown', e => {
    if (['+','=','-'].includes(e.key)) { e.preventDefault(); viewer?.zoom(zoom * (e.key === '-' ? 1/1.15 : 1.15)); }
  }, events);
  select(0);
}
