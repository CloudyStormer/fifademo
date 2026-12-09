import { replayEvents } from './replay-events.js?v=33-front';
import { sampleVarInsert } from './var-insert.js?v=25-gold';

const duration = 10;
const cameras = [
  ['follow', 'Follow'],
  ['overhead', 'Overhead'],
  ['free', 'Free'],
  ['high-left', 'High Behind Left'],
  ['high-right', 'High Behind Right']
];
const icons = {
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zm-9 5 9 5 9-5m-9 5v10"/>',
  locked: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  unlocked: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.5-2"/>',
  camera: '<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="m15.5 10 5-3v10l-5-3"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  collapse: '<path d="M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5"/>',
  play: '<path fill="currentColor" stroke="none" d="M7 4.8v14.4L19 12z"/>',
  pause: '<path fill="currentColor" stroke="none" d="M6.5 5h4v14h-4zm7 0h4v14h-4z"/>'
};
function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
}
function timestamp(time) {
  const tenths = Math.round(time * 10);
  return '0:'+String(Math.floor(tenths / 10)).padStart(2, '0')+'.'+(tenths % 10);
}
function actorLabel(actor) {
  const [team, number] = actor.split('-');
  return (team === 'fra' ? 'ARG' : 'ESP')+' #'+number;
}

function bindFullscreen(shell, parent, room, button, signal, onChange) {
  let expanded = false;
  let sawNativeFullscreen = false;
  let ownsOrientation = false;
  let revision = 0;
  let inlineScroll = 0;
  let outside = [];
  const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  function unlockOrientation() {
    try { screen.orientation?.unlock?.(); } catch { /* The browser may have released it. */ }
  }
  function exitOwnedFullscreen() {
    if (fullscreenElement() !== shell) return;
    try {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      Promise.resolve(exit?.call(document)).catch(() => {});
    } catch { /* Moving the element out of fullscreen also clears it. */ }
  }
  function updateButton() {
    const label = expanded ? 'Exit fullscreen' : 'Enter fullscreen';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.innerHTML = icon(expanded ? 'collapse' : 'expand');
  }
  function exit(notify = true, restore = true) {
    if (!expanded) return false;
    expanded = false;
    revision++;
    sawNativeFullscreen = false;
    if (ownsOrientation) unlockOrientation();
    ownsOrientation = false;
    exitOwnedFullscreen();
    outside.forEach(el => { el.inert = false; });
    outside = [];
    document.body.classList.remove('pitch-open');
    shell.dataset.expanded = 'false';
    shell.removeAttribute('role');
    shell.removeAttribute('aria-modal');
    if (restore) {
      parent.append(shell);
      room.scrollTop = inlineScroll;
      updateButton();
      button.focus({preventScroll:true});
    }
    if (notify) onChange?.(false);
    return true;
  }
  async function nativeChanged() {
    if (fullscreenElement() !== shell) {
      if (sawNativeFullscreen) exit();
      return;
    }
    if (!expanded || signal.aborted) {
      exitOwnedFullscreen();
      return;
    }
    if (sawNativeFullscreen) return;
    sawNativeFullscreen = true;
    const entry = revision;
    try {
      if (!screen.orientation?.lock) return;
      await screen.orientation.lock('landscape');
      if (entry === revision && expanded) ownsOrientation = true;
      else if (!document.querySelector('.pitch-shell[data-expanded="true"]')) unlockOrientation();
    } catch { /* The CSS layout still fills the available screen. */ }
  }
  function enter() {
    expanded = true;
    revision++;
    inlineScroll = room.scrollTop;
    shell.dataset.expanded = 'true';
    shell.setAttribute('role', 'dialog');
    shell.setAttribute('aria-modal', 'true');
    document.body.append(shell);
    document.body.classList.add('pitch-open');
    outside = Array.from(document.body.children).filter(el =>
      el instanceof HTMLElement && el !== shell && !el.inert && !el.matches('script, style, link'));
    outside.forEach(el => { el.inert = true; });
    updateButton();
    button.focus({preventScroll:true});
    try {
      const request = shell.requestFullscreen
        ? shell.requestFullscreen({navigationUI:'hide'})
        : shell.webkitRequestFullscreen?.();
      Promise.resolve(request).then(nativeChanged, () => {});
    } catch { /* Fullscreen may be unavailable inside embedded browsers. */ }
    onChange?.(true);
  }
  button.addEventListener('click', () => { if (!exit()) enter(); }, {signal});
  document.addEventListener('fullscreenchange', nativeChanged, {signal});
  document.addEventListener('webkitfullscreenchange', nativeChanged, {signal});
  signal.addEventListener('abort', () => exit(false, false), {once:true});
  return exit;
}

const offside = replayEvents.find(event => event.contactTime !== undefined);
const tacticalDuration = 2.9;
const insertDuration = offside ? sampleVarInsert(0,offside).duration : 0;

export function openPitchViewer(parent, {onBack, onFullscreenChange}) {
  const life = new AbortController();
  const {signal} = life;
  const shell = document.createElement('section');
  shell.className = 'pitch-shell';
  shell.dataset.expanded = 'false';
  shell.setAttribute('aria-label', '3D replay');
  shell.innerHTML = `
    <div class="pitch-room">
      <header class="pitch-top">
        <button type="button" class="pitch-back" data-replay-back aria-label="Close replay" title="Close replay">${icon('close')}</button>
        <h2>3D Replay</h2>
      </header>
      <div class="pitch-preview">
        <div class="pitch-stage" data-field-stage></div>
        <div class="pitch-readout"><span><b data-camera-name></b> · <b data-event-name></b></span>
          <span data-actor-label></span>
        </div>
        <div class="pitch-review-label" data-review-label hidden><span><b>VAR</b> · Offside review <small>Simulated play</small></span><span data-var-clock></span><span data-var-distance hidden></span></div>
        <div class="pitch-cut" aria-hidden="true" data-cut></div>
        <div class="pitch-pick" role="dialog" aria-label="Confirm follow player" data-pick hidden>
          <strong data-pick-prompt></strong>
          <div><button type="button" data-pick-cancel>Cancel</button><button type="button" data-pick-confirm>Follow</button></div>
        </div>
        <div class="pitch-load" role="status" data-pitch-loading>
          <span data-loading-text>Loading replay</span><progress max="100" value="0"></progress><output>0%</output>
        </div>
        <button type="button" class="pitch-fullscreen" data-fullscreen-toggle aria-label="Enter fullscreen" title="Enter fullscreen">${icon('expand')}</button>
      </div>
      <div class="pitch-controls">
        <div class="pitch-rosters" id="pitch-phone-players" data-rosters role="group" aria-label="Choose a player to follow" hidden>
          <div class="pitch-team pitch-team-arg"><b aria-hidden="true">ARG</b><div data-team-roster="fra" role="group" aria-label="Argentina shirt numbers"></div></div>
          <div class="pitch-team pitch-team-esp"><b aria-hidden="true">ESP</b><div data-team-roster="mor" role="group" aria-label="Spain shirt numbers"></div></div>
        </div>
        <div class="pitch-transport">
          <button type="button" class="pitch-play" data-play aria-label="Pause replay">${icon('pause')}</button>
          <div class="pitch-track"><div class="pitch-ticks" aria-hidden="true"></div><input type="range" min="0" max="10" step="0.01" value="0" data-field-scrub aria-label="Replay timeline"></div>
          <output class="pitch-time" aria-label="Replay time" data-time>0:00.0 <span>/ 0:10.0</span></output>
        </div>
        <div class="pitch-phone-tools" role="group" aria-label="Replay tools">
          <button type="button" data-phone-tool="cameras" aria-controls="pitch-phone-cameras" aria-expanded="false">Cameras</button>
          <button type="button" data-phone-tool="events" aria-controls="pitch-phone-events" aria-expanded="false">Events</button>
          <button type="button" data-phone-tool="players" aria-controls="pitch-phone-players" aria-expanded="false" hidden>Players</button>
        </div>
        <div class="pitch-camera-panel" id="pitch-phone-cameras">
          <div class="pitch-switches">
            <button type="button" class="pitch-switch" role="switch" aria-checked="true" aria-label="Smooth camera transitions" data-smooth><span class="pitch-toggle" aria-hidden="true"></span>Smooth</button>
            <button type="button" class="pitch-switch" role="switch" aria-checked="false" data-lock><span class="pitch-toggle" aria-hidden="true"></span><span data-lock-icon aria-hidden="true"></span><span data-lock-label>Lock player</span></button>
          </div>
          <h3 class="replay-section-title">CAMERA ANGLES</h3>
          <div class="pitch-cameras replay-angles" role="group" aria-label="Camera angles"></div>
        </div>
        <h3 class="replay-section-title">EVENTS</h3>
        <section class="replay-events" id="pitch-phone-events">
          <h4>First Half</h4>
          <div class="pitch-events-list" role="group" aria-label="Illustrative events from the tracking clip"></div>
        </section>
      </div>
    </div>`;
  parent.append(shell);

  const $ = selector => shell.querySelector(selector);
  const room = $('.pitch-room');
  const stage = $('[data-field-stage]');
  const seek = $('[data-field-scrub]');
  const track = $('.pitch-track');
  const timeLabel = $('[data-time]');
  const playButton = $('[data-play]');
  const rosters = $('[data-rosters]');
  const phoneTools = [...shell.querySelectorAll('[data-phone-tool]')];
  const phonePlayers = $('[data-phone-tool="players"]');
  const jerseyButtons = new Map();
  const actorLabelEl = $('[data-actor-label]');
  const lockButton = $('[data-lock]');
  const smoothButton = $('[data-smooth]');
  const popover = $('[data-pick]');
  const cut = $('[data-cut]');
  const varDistance = $('[data-var-distance]');
  const varClock = $('[data-var-clock]');

  const loadStatus = $('[data-pitch-loading]');
  const bar = loadStatus.querySelector('progress');
  const percent = loadStatus.querySelector('output');
  const backButton = $('[data-replay-back]');
  const fullscreenButton = $('[data-fullscreen-toggle]');
  const cameraButtons = new Map(), eventButtons = new Map();
  let engine, frame, lastFrame = null, lastProgress = -1, lastTenth = -1;
  let seconds = 0, playing = true, smooth = true, angle = 'follow', currentEvent;
  let lockedActor = null, pendingActor = null, pointer = null, resumeAfterDrag = false;
  let reviewElapsed = null, tacticalElapsed = null, reviewSeen = false;
  const exitFullscreen = bindFullscreen(shell, parent, room, fullscreenButton, signal, expanded => {
    setPhonePanel('');
    closePicker();
    if (currentEvent) revealEvent(eventButtons.get(currentEvent.id));
    onFullscreenChange?.(expanded);
  });

  function setPhonePanel(panel, restoreFocus = false) {
    const previous = shell.dataset.phonePanel || '';
    if (panel === previous) return false;
    if (panel) shell.dataset.phonePanel = panel;
    else delete shell.dataset.phonePanel;
    for (const button of phoneTools) {
      const tool = button.dataset.phoneTool;
      button.setAttribute('aria-expanded', String(tool === panel));
      if (restoreFocus && tool === previous && button.getClientRects().length) button.focus({preventScroll:true});
    }
    return true;
  }
  for (const button of phoneTools) {
    button.addEventListener('click', () => {
      const panel = button.dataset.phoneTool;
      closePicker();
      setPhonePanel(shell.dataset.phonePanel === panel ? '' : panel);
      if (shell.dataset.phonePanel === 'events') revealEvent(eventButtons.get(currentEvent?.id));
      if (shell.dataset.phonePanel === 'players') syncActor();
    }, {signal});
  }
  stage.addEventListener('pointerdown', () => setPhonePanel(''), {signal});

  for (const [id, label] of cameras) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.angle = id;
    button.setAttribute('aria-label',label);
    button.title = label;
    button.innerHTML = icon(id === 'follow' ? 'cube' : 'camera')+'<span>'+label.replace('High Behind','High')+'</span>';
    button.addEventListener('click', () => {
      selectCamera(id);
      setPhonePanel('', true);
    }, {signal});
    $('.pitch-cameras').append(button);
    cameraButtons.set(id, button);
  }
  for (const event of replayEvents) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'replay-event';
    button.dataset.event = event.id;
    const teamName = event.actor.startsWith('fra-') ? 'Argentina' : 'Spain';
    const number = event.actor.split('-')[1];
    button.innerHTML = '<time></time><span><strong></strong><small></small></span>';
    button.querySelector('time').textContent = timestamp(event.time);
    button.querySelector('strong').textContent = event.label;
    button.querySelector('small').textContent = teamName+' · #'+number;
    button.setAttribute('aria-label', event.label+', '+actorLabel(event.actor)+', '+timestamp(event.time));
    button.addEventListener('click', () => {
      playEvent(event);
      setPhonePanel('', true);
    }, {signal});
    $('.pitch-events-list').append(button);
    eventButtons.set(event.id, button);
    if (event.time > 0) {
      const mark = document.createElement('i');
      mark.style.left = (event.time / duration * 100)+'%';
      $('.pitch-ticks').append(mark);
    }
  }

  // Scroll just the number lane or the event list. Native scrollIntoView
  // would also move the page away from the pitch on short phones.
  function revealInLane(button, lane, horizontal) {
    if (!button || !lane.clientWidth) return;
    const start = horizontal ? button.offsetLeft : button.offsetTop;
    const end = start + (horizontal ? button.offsetWidth : button.offsetHeight);
    const scroll = horizontal ? lane.scrollLeft : lane.scrollTop;
    const size = horizontal ? lane.clientWidth : lane.clientHeight;
    if (start < scroll || end > scroll + size) {
      const offset = start < scroll ? start : end - size;
      if (horizontal) lane.scrollLeft = offset;
      else lane.scrollTop = offset;
    }
  }
  function revealEvent(button) {
    const fullscreen = shell.dataset.expanded === 'true';
    const lane = fullscreen ? $('.pitch-events-list') : $('.replay-events');
    revealInLane(button, lane, fullscreen);
  }
  function populateRosters(players) {
    // A mouse wheel also reaches shirts outside a narrow squad lane.
    for (const lane of rosters.querySelectorAll('[data-team-roster]')) {
      lane.addEventListener('wheel', event => {
        if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
        const before = lane.scrollLeft;
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? lane.clientWidth : 1;
        lane.scrollLeft += event.deltaY * unit;
        if (lane.scrollLeft !== before) event.preventDefault();
      }, {signal,passive:false});
    }
    for (const player of [...players].sort((a,b) => a.number - b.number)) {
      const lane = rosters.querySelector('[data-team-roster="'+player.teamId+'"]');
      if (!lane) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.jersey = player.id;
      button.textContent = player.number;
      button.setAttribute('aria-pressed','false');
      button.setAttribute('aria-label','Follow '+actorLabel(player.id));
      button.title = button.getAttribute('aria-label');
      button.addEventListener('click', () => {
        const rect = button.getBoundingClientRect(), pitch = stage.getBoundingClientRect();
        const cx=(rect.left+rect.width/2-pitch.left)/pitch.width;
        const cy=(rect.top+rect.height/2-pitch.top)/pitch.height;
        const rotated = getComputedStyle(room).getPropertyValue('--pitch-rotated').trim() === '1';
        offerPlayer({id:player.id, x:(rotated ? cy : cx)*stage.clientWidth, y:(rotated ? 1-cx : cy)*stage.clientHeight});
      }, {signal});
      lane.append(button);
      jerseyButtons.set(player.id,button);
    }
  }

  function syncActor() {
    if (!currentEvent) return;
    const actor = angle === 'follow' && lockedActor ? lockedActor : currentEvent.actor;
    shell.dataset.actor = actor;
    const free = angle === 'free';
    const locked = free ? !!engine?.isFreeLocked() : angle === 'follow' && !!lockedActor;
    shell.dataset.locked = String(locked);
    actorLabelEl.textContent = actorLabel(actor);
    actorLabelEl.hidden = angle !== 'follow';
    rosters.hidden = angle !== 'follow' || reviewElapsed !== null || jerseyButtons.size === 0;
    phonePlayers.hidden = rosters.hidden;
    if (rosters.hidden && shell.dataset.phonePanel === 'players') setPhonePanel('');
    for (const [id,button] of jerseyButtons) button.setAttribute('aria-pressed', String(id === actor));
    const active = jerseyButtons.get(actor);
    if (!rosters.hidden && active) revealInLane(active,active.parentElement,true);
    lockButton.hidden = angle !== 'follow' && !free;
    lockButton.disabled = free && (!engine || reviewElapsed !== null);
    $('[data-lock-label]').textContent = free ? 'Lock area' : 'Lock player';
    lockButton.setAttribute('aria-checked', String(locked));
    $('[data-lock-icon]').innerHTML = icon(locked ? 'locked' : 'unlocked');
  }
  function closePicker() {
    popover.hidden = true;
    pendingActor = null;
  }
  function offerPlayer({id,x,y}) {
    if (angle !== 'follow' || reviewElapsed !== null || !engine?.roster.some(player => player.id === id)) return;
    setPlaying(false);
    $('[data-pick-prompt]').textContent = 'Follow '+actorLabel(id)+'?';
    pendingActor = id;
    popover.hidden = false;
    const w = stage.clientWidth, h = stage.clientHeight;
    const pickX = Number.isFinite(x) ? x : w / 2;
    const pickY = Number.isFinite(y) ? y : h * .55;
    popover.style.left = Math.max(4, Math.min(w - popover.offsetWidth - 4, pickX - popover.offsetWidth / 2))+'px';
    const top = pickY > popover.offsetHeight + 14 ? pickY - popover.offsetHeight - 9 : pickY + 9;
    popover.style.top = Math.max(4, Math.min(h - popover.offsetHeight - 4, top))+'px';
    draw(0);
  }
  $('[data-pick-cancel]').addEventListener('click', closePicker, {signal});
  $('[data-pick-confirm]').addEventListener('click', () => {
    if (!pendingActor) return;
    lockedActor = pendingActor;
    closePicker(); syncActor(); setPhonePanel('', true); draw(0);
  }, {signal});
  lockButton.addEventListener('click', () => {
    closePicker();
    if (angle === 'free') {
      if (engine) engine.setFreeLocked(!engine.isFreeLocked());
    } else if (angle === 'follow') {
      lockedActor = lockedActor ? null : currentEvent.actor;
      syncActor();
    }
    draw(0);
  }, {signal});

  function flashCut() {
    if (!cut.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cut.getAnimations().forEach(a => a.cancel());
    cut.animate([{opacity:.78},{opacity:0}], {duration:200, easing:'ease-out'});
  }
  let reviewAngle = null;
  function beginReview() {
    reviewAngle = null;
    closePicker();
    tacticalElapsed = null;
    reviewSeen = true;
    reviewElapsed = 0;
    $('[data-review-label]').hidden = false;
    $('.pitch-readout').hidden = true;
    syncActor();
    flashCut();
  }
  function endReview(transition = true) {
    if (reviewElapsed === null) return;
    reviewElapsed = null;
    $('[data-review-label]').hidden = true;
    $('.pitch-readout').hidden = false;
    syncActor();
    if (transition) flashCut();
  }
  function selectCamera(id) {
    if (angle !== id) endReview();
    closePicker();
    angle = id;
    shell.dataset.camera = id;
    for (const [key, button] of cameraButtons) button.setAttribute('aria-pressed', String(key === id));
    $('[data-camera-name]').textContent = cameraButtons.get(id).getAttribute('aria-label');
    tacticalElapsed = (id === 'overhead' && currentEvent && reviewElapsed === null) ? 0 : null;
    syncActor();
    draw(0);
  }
  function setTime(value) {
    seconds = Math.max(0, Math.min(duration, value));
    let selected = replayEvents[0];
    for (const event of replayEvents) {
      if (seconds + 1e-7 < event.time) break;
      selected = event;
    }
    if (currentEvent !== selected) {
      currentEvent = selected;
      shell.dataset.event = selected.id;
      $('[data-event-name]').textContent = selected.label;
      for (const [id, button] of eventButtons) {
        const active = id === selected.id;
        button.setAttribute('aria-pressed',String(active));
        if (active) button.setAttribute('aria-current','true');
        else button.removeAttribute('aria-current');
      }
      revealEvent(eventButtons.get(selected.id));
      syncActor();
    }
    seek.value = seconds.toFixed(2);
    track.style.setProperty('--pitch-progress', (seconds / duration * 100).toFixed(2)+'%');
    const tenth = Math.round(seconds * 10);
    if (lastTenth !== tenth) {
      lastTenth = tenth;
      timeLabel.firstChild.textContent = timestamp(seconds)+' ';
      seek.setAttribute('aria-valuetext', timestamp(seconds)+' of '+timestamp(duration));
    }
  }
  function seekLive(time) {
    endReview(false);
    closePicker();
    tacticalElapsed = null;
    setTime(time);
    reviewSeen = !!offside && seconds >= offside.time;
    if (seconds >= duration) setPlaying(false);
    draw(0);
  }
  function playEvent(event) {
    seekLive(event.time);
    if (event === offside) beginReview();
    else if (angle === 'overhead') tacticalElapsed = 0;
    setPlaying(true);
    draw(0);
  }
  function setPlaying(value) {
    playing = value;
    lastFrame = null;
    shell.dataset.playing = String(value);
    const label = value ? 'Pause replay' : 'Play replay';
    playButton.setAttribute('aria-label', label);
    playButton.title = label;
    playButton.innerHTML = icon(value ? 'pause' : 'play');
  }
  function togglePlay() {
    closePicker();
    setPhonePanel('');
    if (!playing && seconds >= duration) {
      seekLive(0);
      if (angle === 'overhead') tacticalElapsed = 0;
    }
    setPlaying(!playing);
    draw(0);
  }
  function draw(delta) {
    const review = reviewElapsed !== null;
    const shot = review ? sampleVarInsert(reviewElapsed,offside) : null;
    const wallVisible = !!shot && shot.wallGrowth > 0;
    const tacticalPhase = !review && tacticalElapsed !== null ? tacticalElapsed / tacticalDuration : null;
    if (shot) {
      if (reviewAngle && reviewAngle !== shot.reviewAngle) flashCut();
      reviewAngle = shot.reviewAngle;
      const title = shot.reviewAngle === 'pass' ? shot.stage+' · '+actorLabel(offside.releaseActor)+' → #'+offside.actor.split('-')[1] : shot.stage;
      const cue = title+' · '+shot.elapsed.toFixed(1)+' / '+shot.duration.toFixed(1)+' s';
      if (varClock.textContent !== cue) varClock.textContent = cue;
    }
    shell.dataset.wallVisible = String(wallVisible);
    varDistance.hidden = !shot || shot.markOpacity < .35 || !varDistance.textContent;
    if (shell.dataset.review !== String(review)) shell.dataset.review = String(review);
    if (shell.dataset.tactical !== String(tacticalPhase !== null)) shell.dataset.tactical = String(tacticalPhase !== null);
    if (engine) engine.render(shot?.sample ?? seconds, angle, currentEvent, smooth, delta, {
      playing, lockedActor, tacticalPhase, review, reviewShot:shot, wallVisible
    });
  }
  function advance(delta) {
    if (reviewElapsed !== null) {
      reviewElapsed += delta;
      if (reviewElapsed >= insertDuration) endReview();
      return;
    }
    let sourceDelta = delta;
    if (tacticalElapsed !== null) {
      const slowInterval = Math.min(delta, tacticalDuration - tacticalElapsed);
      sourceDelta = slowInterval * .28 + (delta - slowInterval);
      tacticalElapsed += slowInterval;
      if (tacticalElapsed >= tacticalDuration) tacticalElapsed = null;
    }
    const next = seconds + sourceDelta;
    if (offside && !reviewSeen && seconds < offside.time && next >= offside.time) {
      setTime(offside.time);
      beginReview();
      return;
    }
    const previous = currentEvent;
    setTime(next);
    if (currentEvent !== previous && angle === 'overhead') tacticalElapsed = 0;
    if (seconds >= duration) setPlaying(false);
  }
  function tick(now) {
    const delta = lastFrame === null ? 0 : Math.max(0, (now - lastFrame) / 1000);
    lastFrame = now;
    if (playing && pointer === null) advance(delta);
    draw(delta);
    frame = requestAnimationFrame(tick);
  }

  function seekFromPointer(e) {
    const rect = seek.getBoundingClientRect();
    const rotated = getComputedStyle(room).getPropertyValue('--pitch-rotated').trim() === '1';
    const offset = rotated ? e.clientY - rect.top : e.clientX - rect.left;
    const extent = rotated ? rect.height : rect.width;
    const inset = (parseFloat(getComputedStyle(track).getPropertyValue('--pitch-thumb-size')) || 12) / 2;
    seekLive((offset - inset) / Math.max(1, extent - 2 * inset) * duration);
  }
  seek.addEventListener('pointerdown', e => {
    if (e.button !== 0 || pointer !== null) return;
    e.preventDefault();
    setPhonePanel('');
    seek.focus({preventScroll:true});
    pointer = e.pointerId;
    resumeAfterDrag = playing;
    setPlaying(false);
    seek.setPointerCapture(pointer);
    seekFromPointer(e);
  }, {signal});
  seek.addEventListener('pointermove', e => {
    if (pointer === e.pointerId) seekFromPointer(e);
  }, {signal});
  function endDrag(e) {
    if (pointer !== e.pointerId) return;
    if (e.type === 'pointerup') seekFromPointer(e);
    pointer = null;
    if (resumeAfterDrag && seconds < duration) setPlaying(true);
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) seek.addEventListener(type, endDrag, {signal});
  seek.addEventListener('input', () => seekLive(Number(seek.value)), {signal});
  playButton.addEventListener('click', togglePlay, {signal});
  smoothButton.addEventListener('click', () => {
    smooth = !smooth;
    smoothButton.setAttribute('aria-checked', String(smooth));
    draw(0);
  }, {signal});
  backButton.addEventListener('click', onBack, {signal});
  shell.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (!popover.hidden) closePicker();
      else if (!setPhonePanel('', true) && !exitFullscreen()) onBack();
      return;
    }
    if (e.code === 'Space' && !e.target.closest('button,input,select')) { e.preventDefault(); togglePlay(); }
    if (e.key !== 'Tab') return;
    const stops = [...shell.querySelectorAll('button,input,select')].filter(el => !el.disabled && el.getClientRects().length);
    if (e.shiftKey && document.activeElement === stops[0]) { e.preventDefault(); stops.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === stops.at(-1)) { e.preventDefault(); stops[0].focus(); }
  }, {signal});
  document.addEventListener('visibilitychange', () => { lastFrame = null; }, {signal});
  setTime(0);
  selectCamera('follow');
  setPlaying(true);
  backButton.focus({preventScroll:true});

  async function load() {
    try {
      const {createReplayScene} = await import('./field-replay/engine.js?v=48-pan');
      if (signal.aborted) return;
      const ready = await createReplayScene(stage, {signal, reviewEvent:offside, onPlayerPick:offerPlayer, onFreeLockChange:syncActor, onProgress(fraction) {
        if (!Number.isFinite(fraction) || signal.aborted) return;
        const value = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
        if (value <= lastProgress) return;
        lastProgress = value;
        bar.value = value;
        percent.textContent = value+'%';
      }});
      if (signal.aborted) { ready.dispose(); return; }
      engine = ready;
      const decision = engine.reviewDecision;
      if (decision) varDistance.textContent=(decision.offsidePosition ? 'Offside position' : 'Onside position')+
        ' · '+Math.abs(decision.margin).toFixed(2)+' m';
      populateRosters(ready.roster);
      syncActor();
      draw(0);
      shell.dataset.ready = 'true';
      loadStatus.hidden = true;
      frame = requestAnimationFrame(tick);
    } catch (error) {
      if (signal.aborted) return;
      console.error('Unable to open the pitch replay', error);
      shell.dataset.ready = 'error';
      $('[data-loading-text]').textContent = 'Replay could not be loaded.';
      bar.hidden = percent.hidden = true;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => {
        retry.remove();
        $('[data-loading-text]').textContent = 'Loading replay';
        lastProgress = -1;
        bar.value = 0;
        percent.textContent = '0%';
        bar.hidden = percent.hidden = false;
        load();
      }, {signal, once:true});
      loadStatus.append(retry);
    }
  }
  load();
  return {exitFullscreen, dispose() {
    if (signal.aborted) return;
    life.abort();
    cancelAnimationFrame(frame);
    engine?.dispose();
    shell.remove();
  }};
}
