import {throwIfAborted} from './loading.js?v=37-mobile-fixes';

const crownStart = 900;
const expansionStart = 1120;
const descentStart = 1450;
const groundContact = 3250;
const measurementDuration = 3400;

function measurementAt(dimensions, elapsed) {
  const clampUnit = value => Math.min(1, Math.max(0, value));
  const expansion = clampUnit((elapsed - expansionStart) / (descentStart - expansionStart));
  const descent = clampUnit((elapsed - descentStart) / (groundContact - descentStart));
  const fade = clampUnit((elapsed - groundContact) / (measurementDuration - groundContact));
  const spanProgress = 1 - (1 - clampUnit(elapsed / 1425)) ** 3;
  const finalHeight = Math.round(Number(dimensions.height.toFixed(2)) * 100);
  // Centimetre rounding must not show the final height before the plane touches the floor.
  const height = descent === 1 ? finalHeight
    : Math.min(Math.round(dimensions.height * descent * 100), Math.max(0, finalHeight - 1));
  const phase = elapsed < crownStart ? 'axes'
    : elapsed < descentStart ? 'crown'
    : elapsed < groundContact ? 'scanning' : 'ready';
  return {
    elapsed,
    phase,
    complete: elapsed >= measurementDuration,
    spread: expansion * expansion * (3 - 2 * expansion),
    planeHeight: dimensions.height * (1 - descent),
    crownOpacity: clampUnit((elapsed - crownStart) / 60) * (1 - expansion),
    planeOpacity: clampUnit(expansion * 4) * (1 - fade),
    values: {
      height: (height / 100).toFixed(2) + ' m',
      width: (dimensions.width * spanProgress).toFixed(2) + ' m',
      depth: (dimensions.depth * spanProgress).toFixed(2) + ' m'
    }
  };
}

function paintCompletion(signal) {
  if (document.hidden) return Promise.resolve();
  return new Promise(resolve => {
    let frame=requestAnimationFrame(() => {frame=requestAnimationFrame(finish);});
    function finish() {
      cancelAnimationFrame(frame);
      signal.removeEventListener('abort',finish);
      document.removeEventListener('visibilitychange',finish);
      resolve();
    }
    signal.addEventListener('abort',finish,{once:true});
    document.addEventListener('visibilitychange',finish,{once:true});
  });
}

export async function openPlayerModel(canvas, key, signal, onRender, options) {
  if (key === 'ply') {
    const {openSplat} = await import('./splat.js?v=48-pan');
    throwIfAborted(signal);
    return openSplat(canvas, signal, onRender, options.onProgress, options);
  }
  const {openMesh} = await import('./mesh.js?v=48-pan');
  throwIfAborted(signal);
  return openMesh(canvas, key, signal, onRender, options);
}

export function mountStage(screen, lifetime, initialAppearance = 'default') {
  const stage=screen.querySelector('#model-stage');
  const feedback=screen.querySelector('.model-feedback');
  const feedbackCopy=feedback.querySelector('.model-feedback-copy');
  const progress=feedback.querySelector('.model-progress');
  const progressText=feedback.querySelector('.model-progress-text');
  const buttons=[...screen.querySelectorAll('[role=tab]')];
  const controls=screen.querySelector('.model-appearance');
  const appearanceButtons=[...controls.querySelectorAll('[data-appearance]')];
  const scaleButton=controls.querySelector('[data-scale-view]');
  const summary=screen.querySelector('.scale-summary');
  const source=screen.querySelector('[data-scale-source]');
  const guide=screen.querySelector('.gesture-guide');
  const guideButton=screen.querySelector('[data-gesture-help]');
  const events={signal:lifetime};
  let session,current,viewer,zoom=1,appearance='default',scaleView=false;
  let guideTimer,introShown=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const phase=screen.querySelector('[data-measure-phase]'),clock=screen.querySelector('[data-measure-time]');
  const dimensionFields = summary.querySelectorAll('[data-dimension]');
  let measurementFrame=0;
  function stopMeasurement(){cancelAnimationFrame(measurementFrame);measurementFrame=0;}
  function startMeasurement() {
    stopMeasurement();
    const start = performance.now();
    function tick(now) {
      if (lifetime.aborted || !scaleView || !viewer) return;
      const elapsed = reduced.matches ? measurementDuration
        : Math.min(measurementDuration, Math.max(0, now - start));
      const measurement = measurementAt(viewer.dimensions, elapsed);
      viewer.updateMeasurement(measurement);
      for (const field of dimensionFields) {
        const value = measurement.values[field.dataset.dimension];
        if (field.textContent !== value) field.textContent = value;
      }
      clock.textContent = String(Math.floor(elapsed)).padStart(4, '0');
      if (screen.dataset.measureState !== measurement.phase) {
        screen.dataset.measureState = measurement.phase;
        phase.textContent = {
          axes: 'PROJECTING AXES',
          crown: 'LOCATING CROWN',
          scanning: 'MEASURING HEIGHT',
          ready: 'DIMENSIONS READY'
        }[measurement.phase];
      }
      summary.style.setProperty('--measure-progress', String(elapsed / measurementDuration));
      measurementFrame = measurement.complete ? 0 : requestAnimationFrame(tick);
    }
    tick(start);
  }
  reduced.addEventListener('change',()=>{if(scaleView && reduced.matches)startMeasurement();},events);

  function hideGuide() {
    guide.hidden=true;
    guideButton.setAttribute('aria-expanded','false');
    clearInterval(guideTimer);
  }
  function showGuide() {
    if(!viewer)return;
    hideGuide();guide.hidden=false;
    guideButton.setAttribute('aria-expanded','true');
    const steps=[['rotate','Drag to rotate','One finger or left mouse button'],
      ['pinch','Pinch to zoom','Two fingers or scroll'],
      ['pan','Drag to pan','Two fingers or right mouse button']];
    let index=0;
    const paint=() => {
      const [key,title,copy]=steps[index];guide.dataset.gesture=key;
      guide.querySelector('[data-gesture-title]').textContent=title;
      guide.querySelector('[data-gesture-copy]').textContent=copy;
      guide.querySelectorAll('.gesture-dots i').forEach((dot,i)=>dot.classList.toggle('active',i===index));
    };
    paint(); guideTimer=setInterval(()=>{index=(index+1)%steps.length;paint();},1500);
  }
  function updateScaleUI(enabled) {
    stopMeasurement();scaleView=enabled;
    if(!enabled){delete screen.dataset.measureState;summary.style.removeProperty('--measure-progress');}
    scaleButton.setAttribute('aria-pressed',String(enabled));
    summary.hidden=!enabled;
    screen.classList.toggle('is-scale-view',enabled);
    if(enabled){
      source.textContent=viewer.scaleSource;
      startMeasurement();
    }
  }
  function reset() {
    if(!viewer)return;
    hideGuide();appearance='default';
    appearanceButtons.forEach(b=>b.setAttribute('aria-pressed','false'));
    viewer.setAppearance?.('default');
    viewer.setScaleView(false);updateScaleUI(false);viewer.reset();
  }
  function setProgress(percent) {
    progress.value=percent;progressText.textContent=percent+'%';
  }
  async function select(index, material = 'default') {
    if(current===index&&!session?.signal.aborted)return;
    current=index;session?.abort();viewer=null;hideGuide();
    updateScaleUI(false);session=new AbortController();
    const {signal}=session;
    const tab=buttons[index];
    const modelKey=tab.dataset.modelKey;
    const modelLabel=tab.querySelector('.model-tab-label').textContent;
    const isSplat=modelKey==='ply';
    controls.disabled=true;appearance=isSplat ? 'default' : material;
    appearanceButtons.forEach(b=>{b.disabled=isSplat;b.setAttribute('aria-pressed',String(b.dataset.appearance===appearance));});
    buttons.forEach((btn,i)=>{
      btn.classList.toggle('active',i===index);btn.setAttribute('aria-selected',String(i===index));btn.tabIndex=i===index?0:-1;
    });
    stage.setAttribute('aria-labelledby',tab.id);
    const canvas=document.createElement('canvas');
    canvas.setAttribute('aria-label','Interactive model: '+modelLabel);
    stage.replaceChildren(canvas);delete stage.dataset.model;delete stage.dataset.dimensions;delete stage.dataset.scaleSource;
    feedback.dataset.state='loading';feedbackCopy.textContent='Loading model…';feedback.hidden=false;
    setProgress(0);stage.setAttribute('aria-busy','true');zoom=1;
    try {
      const onProgress=(loaded,total)=>{if(!signal.aborted)setProgress(Math.min(99,Math.floor(loaded/total*100)));};
      const onRender=value=>{if(!signal.aborted)zoom=value;};
      const result=await openPlayerModel(canvas,modelKey,signal,onRender,{appearance,onProgress});
      throwIfAborted(signal);setProgress(100);await paintCompletion(signal);throwIfAborted(signal);
      viewer=result;controls.disabled=false;
      // Stable, non-sensitive DOM diagnostics also make local model-unit checks inspectable.
      stage.dataset.dimensions=JSON.stringify(result.dimensions);
      stage.dataset.scaleSource=result.scaleSource;
      stage.dataset.model=modelKey;
      stage.setAttribute('aria-busy','false');feedback.hidden=true;
      if(!introShown){introShown=true;showGuide();}
    }catch(err) {
      if(signal.aborted)return;
      session.abort();stage.replaceChildren();stage.setAttribute('aria-busy','false');
      feedback.dataset.state='error';feedbackCopy.textContent='Could not load 3D. Select the active tab to retry.';feedback.hidden=false;
      console.error('Model load failed',err);
    }
  }
  lifetime.addEventListener('abort',()=>{session?.abort();hideGuide();stopMeasurement();},{once:true});
  controls.querySelector('[data-reset-model]').addEventListener('click',reset,events);
  scaleButton.addEventListener('click',()=>{
    if(!viewer)return;hideGuide();const next=!scaleView;
    viewer.setScaleView(next);updateScaleUI(next);
  },events);
  for(const button of appearanceButtons)button.addEventListener('click',()=>{
    if(!viewer?.setAppearance)return;
    hideGuide();
    appearance=appearance===button.dataset.appearance?'default':button.dataset.appearance;
    viewer.setAppearance(appearance);
    appearanceButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.appearance===appearance)));
  },events);
  buttons.forEach((btn,i)=>{
    btn.addEventListener('click',()=>{if(viewer&&current===i)reset();else select(i);},events);
    btn.addEventListener('keydown',e=>{
      const next={ArrowRight:(i+1)%3,ArrowLeft:(i+2)%3,Home:0,End:2}[e.key];
      if(next!==undefined){e.preventDefault();buttons[next].focus();select(next);}
    },events);
  });
  guideButton.addEventListener('click',()=>guide.hidden?showGuide():hideGuide(),events);

  stage.addEventListener('pointerdown',hideGuide,events);
  stage.addEventListener('wheel',hideGuide,{...events,passive:true});
  const toggleZoom=()=>viewer?.zoom(zoom>1.1?1:1.45);
  stage.addEventListener('dblclick',e=>{if(!e.sourceCapabilities?.firesTouchEvents)toggleZoom();},events);
  const fingers=new Set();let tap,previous;
  stage.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse')return;
    fingers.add(e.pointerId);if(fingers.size>1){tap=previous=null;return;}
    tap={x:e.clientX,y:e.clientY,t:e.timeStamp};
  },events);
  stage.addEventListener('pointermove',e=>{
    if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>10)tap=previous=null;
  },events);
  stage.addEventListener('pointercancel',e=>{fingers.delete(e.pointerId);tap=previous=null;},events);
  stage.addEventListener('pointerup',e=>{
    if(!fingers.delete(e.pointerId)||!tap)return;
    if(e.timeStamp-tap.t<300){
      if(previous&&tap.t-previous.t<350&&Math.hypot(tap.x-previous.x,tap.y-previous.y)<25){toggleZoom();previous=null;}
      else previous=tap;
    }tap=null;
  },events);
  stage.addEventListener('keydown',e=>{
    if(e.key==='Home'){e.preventDefault();reset();}
    else if(['+','=','-'].includes(e.key)){e.preventDefault();hideGuide();viewer?.zoom(zoom*(e.key==='-'?1/1.15:1.15));}
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();hideGuide();viewer?.rotate(e.key==='ArrowLeft'?-.15:.15);
    }
  },events);
  select(buttons.findIndex(button=>button.getAttribute('aria-selected')==='true'), initialAppearance);
}
