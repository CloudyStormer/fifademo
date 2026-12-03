const modes = [
  {key:'scan', name:'Raw Mesh'}, {key:'avatar', name:'Transferred Mesh'}, {key:'ply', name:'3D Gaussian Splatting'}
];

export function mountStage(screen, lifetime) {
  const stage = screen.querySelector('#model-stage');
  const panel = screen.querySelector('.model-information');
  const feedback = screen.querySelector('.model-feedback');
  const feedbackCopy = feedback.querySelector('.model-feedback-copy');
  const progress = feedback.querySelector('.model-progress');
  const progressText = feedback.querySelector('.model-progress-text');
  const buttons = [...screen.querySelectorAll('[role=tab]')];
  const appearanceControls = screen.querySelector('.model-appearance');
  const appearanceButtons = [...screen.querySelectorAll('.model-appearance [data-appearance]')];
  const lightButton = appearanceControls?.querySelector('[data-environment-light]');
  const fields = Object.fromEntries([...panel.querySelectorAll('[data-field]')].map(el => [el.dataset.field, el]));
  let session, current, viewer, zoom = 1;
  let appearance = 'default';
  let environmentLight = lightButton?.getAttribute('aria-pressed') === 'true';
  function showFeedback(state, message) {
    feedback.dataset.state = state;
    feedbackCopy.textContent = message;
    feedback.hidden = false;
  }
  lifetime.addEventListener('abort', () => session?.abort(), {once:true});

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
    for (const field of Object.values(fields)) field.textContent = '—';
    showFeedback('loading', 'Loading model…');
    progress.removeAttribute('value');
    progressText.textContent = '';
    stage.setAttribute('aria-busy','true');
    zoom = 1;
    let frames = 0;
    const reportFrame = value => {
      if (signal.aborted) return;
      zoom = value;
      frames++;
    };
    const loading = {
      onProgress(loaded, total) {
        if (signal.aborted) return;
        if (feedback.dataset.state !== 'downloading') showFeedback('downloading', 'Downloading model…');
        let text;
        if (total === null) {
          progress.removeAttribute('value');
          text = loaded ? `${(loaded / 1_000_000).toFixed(1)} MB received` : '';
        } else {
          const percent = loaded === total ? 100 : Math.floor(loaded / total * 100);
          if (progress.position < 0 || progress.value !== percent) progress.value = percent;
          text = percent + '%';
        }
        if (progressText.textContent !== text) progressText.textContent = text;
      },
      onPreparing() {
        if (signal.aborted) return;
        progressText.textContent = '';
        showFeedback('preparing', 'Preparing model…');
      }
    };
    try {
      const lib = isSplat ? await import('./splat.js?v=8') : await import('./mesh.js?v=8');
      signal.throwIfAborted();
      const result = isSplat
        ? await lib.openSplat(canvas,signal,reportFrame,loading)
        : await lib.openMesh(canvas,mode.key,signal,reportFrame,{appearance, environmentLight, ...loading});
      signal.throwIfAborted();
      if (!isSplat && appearanceControls) {
        appearanceControls.disabled = false;
      }
      viewer = result;
      fields.asset.textContent = result.file;
      fields.vertices.textContent = result.vertices.toLocaleString('en-US');
      fields.faces.textContent = result.faces.toLocaleString('en-US');
      fields.fov.textContent = String(Math.round(result.fov));
      feedback.hidden = true;
      stage.setAttribute('aria-busy','false');
      frames = 0;
      let sampledAt = performance.now();
      const fpsTimer = setInterval(() => {
        const now = performance.now();
        const fps = (frames * 1000 / (now - sampledAt)).toFixed(1);
        if (fields.fps.textContent !== fps) fields.fps.textContent = fps;
        sampledAt = now;
        frames = 0;
      }, 500);
      signal.addEventListener('abort', () => clearInterval(fpsTimer), {once:true});
    } catch (err) {
      if (signal.aborted) return;
      session.abort();
      stage.replaceChildren();
      stage.setAttribute('aria-busy','false');
      showFeedback('error', 'Could not load 3D. Tap the active tab to retry.');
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
      if (next === 'default') {
        setEnvironmentLight(false);
        viewer.reset();
      }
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
    btn.addEventListener('click', () => {
      if (viewer && current === i) viewer.reset();
      else select(i);
    }, events);
    btn.addEventListener('keydown', e => {
      const next = {ArrowRight:(i + 1) % 3, ArrowLeft:(i + 2) % 3, Home:0, End:2}[e.key];
      if (next !== undefined) { e.preventDefault(); buttons[next].focus(); select(next); }
    }, events);
  });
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
    if (e.key === 'Home') { e.preventDefault(); viewer?.reset(); }
    else if (['+','=','-'].includes(e.key)) { e.preventDefault(); viewer?.zoom(zoom * (e.key === '-' ? 1/1.15 : 1.15)); }
  }, events);
  select(0);
}
