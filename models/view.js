(() => {
  const asset = 'assets/';
  function modelControl(icon,label,control,pressed){
    const pressedAttribute=pressed===undefined?'':' aria-pressed="'+pressed+'"';
    return '<button class="circle-button model-appearance-button" type="button" '+control+' aria-label="'+label+'" title="'+label+'"'+pressedAttribute+' aria-controls="model-stage">'+
      '<img src="'+asset+icon+'" width="18" height="18" alt="">'+'</button>';
  }
  window.mountDemoModel = function(host, navigation, signal, initialView = {}) {
    const modes = [
      {key:'ply', label:'3DGS'},
      {key:'scan', label:'Raw Mesh'},
      {key:'avatar', label:'Standardized Avatar', title:'Transfer Mesh'}
    ];
    const arrow = '<span class="workflow-arrow" aria-hidden="true"><svg viewBox="0 0 24 16"><path d="M2 8h18m-5-5 5 5-5 5"/></svg></span>';
    const initialKey = modes.find(mode => mode.key === initialView.key)?.key || modes[0].key;
    const initialAppearance = initialKey !== 'ply' && ['white','wireframe'].includes(initialView.appearance)
      ? initialView.appearance : 'default';
    const tabs = modes.map(({key,label,title}, index) => {
      const selected = key === initialKey;
      return `${index === 0 ? '' : arrow}
        <button id="model-tab-${index}" type="button" role="tab" class="model-tab${selected ? ' active' : ''}"
          data-model-key="${key}" aria-selected="${selected}" aria-controls="model-stage"
          tabindex="${selected ? 0 : -1}"${title ? ` title="${title}"` : ''}>
          <span class="workflow-step" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
          <span class="model-tab-label">${label}</span>
        </button>`;
    }).join('');
    host.innerHTML='<section class="screen model-screen" aria-label="3D player model">'+navigation+
      '<div class="model-tabs" role="tablist" aria-label="Reconstruction workflow, left to right">'+tabs+'</div>'+
      '<div class="model-stage" id="model-stage" role="tabpanel" tabindex="0" aria-busy="true" aria-label="Interactive player model"></div>'+
      '<div class="model-feedback" data-state="loading">'+
      '<span class="model-feedback-copy" role="status">Loading model…</span>'+
      '<progress class="model-progress" max="100" value="0" aria-label="Model loading progress"></progress>'+
      '<span class="model-progress-text" aria-hidden="true">0%</span></div>'+
      '<fieldset class="model-appearance" aria-label="Model display controls" disabled>'+
      modelControl('model-reset.svg?v=19','Reset view','data-reset-model')+
      modelControl('model-white.svg','White model','data-appearance="white"',initialAppearance === 'white')+
      modelControl('model-wireframe.svg?v=19','Wireframe','data-appearance="wireframe"',initialAppearance === 'wireframe')+
      modelControl('model-scale.svg?v=19','Scale view','data-scale-view',false)+'</fieldset>'+
      `<section class="scale-summary" hidden aria-labelledby="model-dimensions-title">
        <header class="scale-summary-heading">
          <h2 id="model-dimensions-title">MODEL DIMENSIONS</h2>
          <small data-scale-source></small>
        </header>
        <div><span>HEIGHT</span><strong data-dimension="height">—</strong></div>
        <div><span>WIDTH</span><strong data-dimension="width">—</strong></div>
        <div><span>DEPTH</span><strong data-dimension="depth">—</strong></div>
        <div class="measurement-status">
          <span class="measurement-phase" role="status" data-measure-phase>DIMENSIONS READY</span>
          <span class="measurement-clock" aria-hidden="true">VIEW <b data-measure-time>0000</b> ms</span>
          <i class="measurement-track" aria-hidden="true"><i></i></i>
        </div>
      </section>
      <div class="world-footer">
        <span>0.20 m grid</span>
        <button type="button" data-gesture-help aria-label="Gesture help" aria-controls="model-gesture-guide" aria-expanded="false">
          <span aria-hidden="true">?</span>
        </button>
      </div>`+
      '<aside id="model-gesture-guide" class="gesture-guide" hidden aria-label="3D gesture guide">'+
      '<div class="gesture-demo" aria-hidden="true"><svg class="gesture-hand" viewBox="0 0 72 72"><path d="M27 36V17a4 4 0 0 1 8 0v17-6a4 4 0 0 1 8 0v7-5a4 4 0 0 1 8 0v8-3a4 4 0 0 1 8 0v14c0 11-7 17-17 17h-3c-6 0-9-3-12-7L15 43c-4-6 3-10 7-6l5 5"/><path class="second-finger" d="M43 30V18a4 4 0 0 0-8 0"/></svg><span class="gesture-direction">↔</span></div>'+
      '<strong data-gesture-title>Drag to rotate</strong><p data-gesture-copy>One finger or left mouse button</p><div class="gesture-dots" aria-hidden="true"><i class="active"></i><i></i><i></i></div></aside></section>';
    const screen = host.firstElementChild;
    import('./stage.js?v=38-selection').then(({mountStage}) => {
      if (!signal.aborted) mountStage(screen,signal,initialAppearance);
    }).catch(() => {
      if (signal.aborted) return;
      screen.querySelector('#model-stage').setAttribute('aria-busy','false');
      screen.querySelector('.model-feedback').dataset.state='error';
      screen.querySelector('.model-feedback-copy').textContent='Could not open the 3D viewer. Reload to retry.';
    });
  };
})();
