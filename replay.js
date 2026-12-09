import { openPitchViewer } from "./pitch-viewer.js?v=50-phone-replay";

const cube='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10v10M3 7l9 5 9-5"/></svg>';
const backIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m14 5-7 7 7 7"/></svg>';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function playerOverview(){
 const polar=(radius,i)=>[150+Math.sin(i*Math.PI/3)*radius,155-Math.cos(i*Math.PI/3)*radius];
 const points=values=>values.map((v,i)=>polar(v,i).join(',')).join(' ');
 const rings=[22,44,66,88,110].map(radius=>`<polygon points="${points(Array(6).fill(radius))}"/>`).join('');
 const axes=Array.from({length:6},(_,i)=>{const [x,y]=polar(110,i);return `<path d="M150 155 ${x} ${y}"/>`;}).join('');
 const sample=[28,77,61,63,43,33];
 return `<h3 class="statistics-overview-title">Overview</h3><p class="statistics-subtitle">Compare your main statistics with other players</p><svg class="statistics-radar" viewBox="0 0 300 310" role="img" aria-label="Sample player comparison radar chart"><g fill="none" stroke="#777" stroke-width=".6">${rings}${axes}</g><polygon points="${points(sample)}" fill="#4b9bd033" stroke="#4b9bd0" stroke-width="1.3"/>${sample.map((v,i)=>{const [x,y]=polar(v,i);return `<circle cx="${x}" cy="${y}" r="2.5" fill="#4b9bd0"/>`;}).join('')}<g fill="#eee" font-family="Open Sans Condensed,Arial Narrow,sans-serif" font-size="10" text-anchor="middle"><text x="150" y="14">Attempts at Goal</text><text x="265" y="88">Crosses</text><text x="264" y="226">Pass accuracy</text><text x="150" y="293">Distance covered</text><text x="39" y="226">Top speed</text><text x="39" y="88">Sprints</text><text x="39" y="101">(&gt;20 km/h)</text></g></svg><p class="statistics-chart-note">Sample player comparison</p>`;
}

export function mountMatchFlow(root,{match,onClose,signal,onViewChange,onFullscreenChange}) {
 const events={signal};
 const flag=code=>`<img src="${window.FLAG_ASSETS[code]}" alt="" class="statistics-flag">`;
 root.className='match-flow-root';
 root.innerHTML=`<section class="statistics-screen" aria-label="Match statistics">
  <nav class="flow-nav" aria-label="Statistics navigation"><button type="button" class="flow-back" data-flow-close aria-label="Back to Messi profile">${backIcon}</button><button type="button" class="brand-home" data-action="welcome" aria-label="Back to login" title="Back to login"><img src="assets/list1-imgFifaLogo.svg" alt="FIFA"></button><button type="button" class="flow-info" data-info aria-label="About these statistics">i</button></nav>
  <div class="statistics-scroll"><div class="statistics-date">${escape(match.date)} <span>GMT-4</span></div>
  <h1 class="statistics-venue">New York/New Jersey Stadium</h1>
  <div class="statistics-score"><div>${flag(match.homeCode)}<strong>${escape(match.home)}</strong>${match.homeCode==='es'?'<small>Ferran <b>106′</b></small>':''}</div>
  <div><strong class="statistics-result">${escape(match.score)}</strong><p>${match.outcome.map(escape).join('<br>')}</p><small>◷ &nbsp;140 min</small></div>
  <div>${flag(match.awayCode)}<strong>${escape(match.away)}</strong></div></div>
  <div class="statistics-switch" role="tablist" aria-label="Statistics scope"><button type="button" role="tab" aria-selected="true" data-scope="player" aria-controls="performance-panel" id="scope-player">PLAYER</button><button type="button" role="tab" aria-selected="false" data-scope="team" aria-controls="performance-panel" id="scope-team">TEAM</button></div>
  <h2 class="line-heading statistics-heading">PERFORMANCE</h2>
  <div id="performance-panel" role="tabpanel" aria-labelledby="scope-player"></div>
  <div class="statistics-actions" hidden>
   <button type="button" class="replay-pill" data-open-replay="hl">
    <span class="pill-icon" aria-hidden="true">▶</span><span class="pill-label">MATCH HIGHLIGHTS</span>
   </button>
   <button type="button" class="replay-pill replay-3d" data-open-replay="3d">
    <span class="pill-icon" aria-hidden="true">${cube}</span><span class="pill-label">WATCH 3D REPLAY</span>
   </button>
  </div>
  <div class="statistics-analysis" data-statistics-analysis></div>
  <p class="statistics-fixture">Sample match statistics · Interactive prototype</p></div></section>
  <section class="highlights-screen" hidden aria-label="Match highlights reference"><div class="highlights-scroll"><div class="highlights-image-page"><img src="assets/match-highlights-reference.png" alt="Highlights: television feed, camera angles and first-half match events" width="1206" height="2622"><button type="button" class="highlights-close" data-highlights-back aria-label="Close highlights"></button></div></div></section>
  <div class="flow-toast" role="status" aria-live="polite"></div>`;
 const stats=root.querySelector('.statistics-screen'),highlights=root.querySelector('.highlights-screen');
 const actions=root.querySelector('.statistics-actions');
 const toastEl=root.querySelector('.flow-toast');
 let currentView='statistics', pitchViewer=null, toastTimer;
 let viewReturnFocus=null;
 const scopeButtons=[...root.querySelectorAll('[data-scope]')];
 function setScope(value) {
  scopeButtons.forEach(b=>{const selected=b.dataset.scope===value;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;});
  const panel=root.querySelector('#performance-panel');panel.setAttribute('aria-labelledby','scope-'+value);
  stats.dataset.scope=value;
  actions.hidden=value!=='team';
  const labels=['Shot','Top speed','Distance covered','Pass accuracy'];
  const iconPositions=['-168.42%','-436.84%','-710.53%','-973.68%'];
  const pitchIcon='<svg viewBox="0 0 40 30" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 2h36v26H2zM20 2v26M2 10h7v10H2m36-10h-7v10h7"/><circle cx="20" cy="15" r="5"/><circle cx="11" cy="7" r="1"/><circle cx="29" cy="23" r="1"/></svg>';
  panel.innerHTML=value==='team'?`<div class="possession-title">${pitchIcon}Possession</div><div class="possession-flags">${flag(match.homeCode)}${flag(match.awayCode)}</div><div class="possession-track"><i></i><i></i><i></i></div><div class="possession-values"><strong>60%</strong><span>In contest</span><strong>32%</strong></div>`:
   `<div class="player-performance">${labels.map((name,i)=>`<div><div class="statistics-metric-icon" aria-hidden="true"><img src="assets/player-performance-atlas.png" alt="" style="width:1236.84%;height:3005.88%;left:${iconPositions[i]};top:-2235.29%"></div><strong>${escape(match.metrics[i])}</strong><span>${name}</span></div>`).join('')}</div>`;
  root.querySelector('[data-statistics-analysis]').innerHTML=value==='player'?playerOverview():`<h2 class="statistics-section-heading">ATTACKING</h2><h3 class="statistics-attacking">Final Third Entries</h3><p class="statistics-subtitle">Areas of the final third entered on route to goal</p><div class="statistics-team-pitch" aria-hidden="true">${pitchIcon}</div>`;

 }
 function toast(copy){clearTimeout(toastTimer);toastEl.textContent=copy;toastEl.classList.add('show');toastTimer=setTimeout(()=>toastEl.classList.remove('show'),1600);}
 function setView(view,fromGesture=false,trigger=document.activeElement){
  if(!['statistics','replay','highlights'].includes(view)||currentView===view)return;
  if(currentView==='statistics')viewReturnFocus=trigger;
  pitchViewer?.dispose();
  pitchViewer=null;
  currentView=view;
  stats.hidden=view!=='statistics';
  highlights.hidden=view!=='highlights';
  if(view==='replay'){
   pitchViewer=openPitchViewer(root,{onBack:back,onFullscreenChange});
  }else if(view==='highlights'){
   root.querySelector('[data-highlights-back]').focus({preventScroll:true});
  }else{
   (viewReturnFocus?.isConnected?viewReturnFocus:root.querySelector('[data-flow-close]')).focus({preventScroll:true});
  }
  if(fromGesture)onViewChange?.(view);
 }
 function back(){
  if(pitchViewer?.exitFullscreen())return;
  if(currentView==='statistics'){onClose();return;}
  setView('statistics',true);
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-flow-close'))onClose();
  else if(b.hasAttribute('data-info'))toast('Sample match statistics for this interactive demo.');
  else if(b.dataset.scope)setScope(b.dataset.scope);
  else if(b.dataset.openReplay)setView(b.dataset.openReplay==='hl'?'highlights':'replay',true,b);
  else if(b.hasAttribute('data-highlights-back'))back();
 },events);
 root.addEventListener('keydown',e=>{
  if(e.target.matches('[data-scope]')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
   e.preventDefault();const next=e.key==='Home'?'player':e.key==='End'?'team':e.target.dataset.scope==='player'?'team':'player';setScope(next);root.querySelector('[data-scope="'+next+'"]').focus();
  }
  if(e.key==='Tab'){
   const visible=[...root.querySelectorAll('button,input')].filter(x=>!x.disabled&&x.getClientRects().length&&x.tabIndex>=0);
   const first=visible[0],last=visible[visible.length-1];
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }
 },events);
 signal.addEventListener('abort',()=>{clearTimeout(toastTimer);pitchViewer?.dispose();root.remove();},{once:true});
 setScope('player');root.querySelector('[data-flow-close]').focus({preventScroll:true});
 return{back,setView,exitFullscreen(){pitchViewer?.exitFullscreen(false);}};
}
