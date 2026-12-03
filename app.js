(function(){
  'use strict';
  const app = document.getElementById('app');
  const phone = document.getElementById('phone');
  const overlay = document.getElementById('overlay-root');
  const caption = document.getElementById('preview-caption');
  const announce = document.getElementById('announcement');
  const ASSET = 'assets/';
  const knownFlags = {
    jo:{src:ASSET+'list1-imgFifaFlagsJorJordan1.svg',width:100,height:66.67},
    de:{src:ASSET+'list1-imgFifaFlagsGerGermany1.svg',width:100,height:66.67}
  };
  const countries=[
    ['jo','Jordan','约旦'],['de','Germany','德国'],['fr','France','法国'],
    ['cz','Czechia','捷克'],['hr','Croatia','克罗地亚'],['ba','Bosnia And Herzegovina','波黑'],
    ['be','Belgium','比利时'],['at','Austria','奥地利'],['gb','England','英格兰'],
    ['pt','Portugal','葡萄牙'],['tr','Türkiye','土耳其'],['ch','Switzerland','瑞士'],
    ['qa','Qatar','卡塔尔'],['sa','Saudi Arabia','沙特阿拉伯'],['py','Paraguay','巴拉圭'],
    ['ar','Argentina','阿根廷']
  ];
  const matches=[
    {id:'spain',date:'July 19, 2026 at 15:00',shortDate:'Jul 19',home:'SPAIN',homeCode:'es',away:'ARGENTINA',awayCode:'ar',score:'1 - 0',outcome:['Spain win after','extra time'],metrics:['1','30.4 km/h','8.5 km','77%']},
    {id:'france',date:'July 14, 2026 at 19:00',shortDate:'Jul 14',home:'ARGENTINA',homeCode:'ar',away:'FRANCE',awayCode:'fr',score:'2 - 1',outcome:['Argentina win in','regular time'],metrics:['4','31.2 km/h','9.7 km','89%']},
    {id:'germany',date:'July 9, 2026 at 18:00',shortDate:'Jul 9',home:'ARGENTINA',homeCode:'ar',away:'GERMANY',awayCode:'de',score:'3 - 0',outcome:['Argentina win in','regular time'],metrics:['5','30.8 km/h','8.9 km','92%']}
  ];
  const metricLabels=['Shot','Top speed','Distance covered','Pass accuracy'];
  const iconLeft=['-168.42%','-436.84%','-710.53%','-973.68%'];
  const state={route:'teams',query:'',teamsScroll:0,rosterScroll:0,match:0};
  let lastFocus=null;
  let carouselTarget=null;
  function escapeHTML(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function img(file,cls,alt,w,h){
    return '<img src="'+file+'" class="'+(cls||'')+'" alt="'+(alt||'')+'" draggable="false"'+(w?' width="'+w+'"':'')+(h?' height="'+h+'"':'')+'>';
  }
  function roundButton(icon,action,label,position,yellow){
    return '<button type="button" class="circle-button '+(position||'')+(yellow?' yellow':'')+'" data-action="'+action+'" aria-label="'+label+'">'+img(ASSET+icon,'','',18,18)+'</button>';
  }
  function nav(left,right){
    return '<nav class="nav" aria-label="App navigation">'+(left||'')+img(ASSET+'list1-imgFifaLogo.svg','logo','FIFA',68,22)+(right||'')+'</nav>';
  }
  function emblem(){
    return '<div class="emblem" role="img" aria-label="FIFA World Cup 2026">'+img(ASSET+'list1-imgWorldCupEmblem.png','','')+'</div>';
  }
  function flagData(code){return knownFlags[code]||(window.FLAG_ASSETS||{})[code];}
  function flagAtlas(d,cls){
    const a=d.atlas;
    return '<div class="'+cls+' atlas-clip" aria-hidden="true">'+img(a.src,'','').replace('<img ','<img style="width:'+a.widthPercent+'%;height:'+a.heightPercent+'%;left:'+a.leftPercent+'%;top:'+a.topPercent+'%;" ')+'</div>';
  }
  function countryFlag(code){
    if(code==='be'||code==='ch')return '<div class="flag-slot flag-css-'+(code==='be'?'belgium':'switzerland')+'" aria-hidden="true"></div>';
    const d=flagData(code);
    if(!d)return '<div class="flag-slot" data-missing-flag="'+code+'"></div>';
    if(d.atlas)return flagAtlas(d,'flag-slot');
    let style='';
    if(d.width!==100&&d.width!==84)style='transform:scale('+Math.max(84/d.width,56/d.height)+');';
    return '<div class="flag-slot" aria-hidden="true"><span class="flag-original" style="'+style+'">'+img(d.src,'','',d.width,d.height)+'</span></div>';
  }
  function atlasClip(cls,width,height,left,top,extra){
    return '<div class="atlas-clip '+cls+'" '+(extra||'')+'>'+img(ASSET+'player-performance-atlas.png','','').replace('<img ','<img style="width:'+width+';height:'+height+';left:'+left+';top:'+top+';" ')+'</div>';
  }
  function matchFlag(code){
    if(code==='es'||code==='ar'){
      return atlasClip('match-flag','734.38%','2433.33%',code==='es'?'-106.25%':'-528.13%','-1342.86%','aria-hidden="true"');
    }
    const d=flagData(code);
    if(!d)return '<div class="match-flag"></div>';
    if(d.atlas)return flagAtlas(d,'match-flag');
    const scale=Math.max(54.74/d.width,35.918/d.height);
    return '<div class="match-flag" aria-hidden="true"><span class="flag-original" style="transform:scale('+scale+')">'+img(d.src,'','',d.width,d.height)+'</span></div>';
  }
  function rememberScroll(){
    const list=document.querySelector('.teams-list');if(list)state.teamsScroll=list.scrollTop;
    const roster=document.querySelector('.roster-scroll');if(roster)state.rosterScroll=roster.scrollTop;
  }
  function go(route,replace){
    rememberScroll();closeSheet();state.route=route;
    const url='#'+route;
    if(replace)history.replaceState({route:route},'',url);else history.pushState({route:route},'',url);
    render();
  }
  let modelSession;
  function render(){
    modelSession?.abort();
    modelSession = null;
    phone.dataset.route=state.route;
    if(state.route==='argentina')renderRoster();
    else if(state.route==='messi')renderPlayer();
    else if(state.route==='model')renderModel();
    else{state.route='teams';renderTeams();}
    const labels={teams:'Teams · scroll down to Argentina',argentina:'Argentina · select Messi in Attackers',messi:'Lionel Messi · swipe between three matches',model:'3D model · drag to rotate · pinch to zoom'};
    caption.textContent=labels[state.route];
    announce.textContent={teams:'Teams',argentina:'Argentina squad',messi:'Lionel Messi, recent matches',model:'Interactive 3D model'}[state.route];
  }
  function renderTeams(){
    app.innerHTML='<section class="screen teams-screen" aria-label="Teams">'+
      nav(roundButton('list1-imgDensityMedium.svg','menu','Open menu','left'))+
      '<div class="tournament">'+emblem()+'<p>FIFA World Cup 2026™</p></div>'+
      '<h1 class="line-heading teams-heading">TEAMS</h1>'+
      '<label class="search-box"><span class="sr-only">Search teams</span><input id="team-search" type="search" autocomplete="off" spellcheck="false" placeholder="Search" aria-label="Search teams" value="'+escapeHTML(state.query)+'">'+img(ASSET+'list1-imgSearch.svg','','',18,18)+'</label>'+
      '<div class="teams-list" tabindex="0" aria-label="Team list, scroll to Argentina"><div class="team-grid" id="team-grid"></div></div></section>';
    renderCountryGrid();
    document.querySelector('.teams-list').scrollTop=state.teamsScroll;
    document.getElementById('team-search').addEventListener('input',function(e){
      state.query=e.target.value;state.teamsScroll=0;renderCountryGrid();document.querySelector('.teams-list').scrollTop=0;
    });
  }
  function renderCountryGrid(){
    const query=state.query.trim().toLocaleLowerCase();
    const visible=countries.filter(function(c){return (c[1]+' '+c[2]).toLocaleLowerCase().includes(query)||(query==='turkey'&&c[0]==='tr');});
    document.getElementById('team-grid').innerHTML=visible.length?visible.map(function(c){
      const interactive=c[0]==='ar';
      const tag=interactive?'button':'div';
      return '<'+tag+' class="team-card'+(interactive?' selectable':'')+'"'+(interactive?' type="button" data-action="argentina" aria-label="Argentina, view squad"':'')+' data-country="'+c[0]+'"><div class="team-image-area">'+countryFlag(c[0])+'</div><span class="team-label'+(c[0]==='ba'?' long':'')+'">'+c[1]+'</span></'+tag+'>';
    }).join(''):'<p class="empty-state">No teams found.<br>Try “Argentina” or “ar”.</p>';
  }
  function playerCard(p){
    const messi=p.name==='Messi Lionel',tag=messi?'button':'div';
    let picture;
    if(p.crop){
      const c=p.crop;
      picture=img(p.localAsset,'cropped','').replace('<img ','<img style="width:'+c.widthPercent+'%;height:'+c.heightPercent+'%;left:'+c.leftPercent+'%;top:'+c.topPercent+'%;" ');
    }else picture=img(p.localAsset,p.fit==='contain'?'contain':'','');
    return '<'+tag+' class="player-card"'+(messi?' type="button" data-action="messi" aria-label="Lionel Messi, view player profile"':'')+'><div class="player-picture">'+picture+'</div><span class="player-name">'+p.name+'</span></'+tag+'>';
  }
  function renderRoster(){
    const groups=window.ROSTER||[];
    app.innerHTML='<section class="screen roster-screen" aria-label="Argentina squad"><div class="team-hero">'+img(ASSET+'roster-3-img.png','flag-backdrop','Argentina flag with FIFA World Cup 2026 emblem')+
      '<h1 class="line-heading team-title">ARGENTINA</h1></div>'+
      nav(roundButton('roster-3-imgFrame21.svg','teams','Back to teams','left'),roundButton('roster-3-imgClose.svg','teams','Close Argentina squad','right'))+
      '<div class="roster-scroll" tabindex="0" aria-label="Argentina players, grouped by position">'+groups.map(function(g){return '<section class="roster-group '+g.id+'" aria-labelledby="heading-'+g.id+'"><h2 class="group-title" id="heading-'+g.id+'">'+g.title+'</h2><div class="player-grid">'+g.players.map(playerCard).join('')+'</div></section>';}).join('')+'</div></section>';
    document.querySelector('.roster-scroll').scrollTop=state.rosterScroll;
  }
  function matchCard(m,index){
    return '<article class="match-slide" aria-label="Match '+(index+1)+' of 3: '+m.home+' '+m.score+' '+m.away+'" data-match="'+index+'"><div class="match-card">'+
      img(ASSET+'player-card-pattern.svg','card-texture','',111.4286,112.8)+
      '<div class="match-date"><time>'+m.date+'</time><span class="timezone">GMT-4</span></div>'+
      '<div class="match-scoreline"><div class="match-team">'+matchFlag(m.homeCode)+'<span class="match-team-name">'+m.home+'</span></div><strong class="score">'+m.score+'</strong><div class="match-team">'+matchFlag(m.awayCode)+'<span class="match-team-name">'+m.away+'</span></div></div>'+
      '<div class="match-outcome">'+m.outcome.join('<br>')+'</div>'+
      '<div class="performance-heading"><span>YOUR<br>PERFORMANCE</span></div>'+
      '<div class="performance-metrics">'+m.metrics.map(function(value,i){return '<div class="metric">'+atlasClip('','1236.84%','3005.88%',iconLeft[i],'-2235.29%','aria-hidden="true"')+'<strong>'+value+'</strong><small>'+metricLabels[i]+'</small></div>';}).join('')+'</div>'+
      '<button type="button" class="stats-button" data-action="stats" data-match-index="'+index+'"><span class="stats-arrow">'+img(ASSET+'player-arrow-background.svg','','',32.502,32.497)+img(ASSET+'player-up-arrow.svg','up','')+'</span>VIEW ALL STATISTICS</button></div></article>';
  }
  function renderPlayer(){
    app.innerHTML='<section class="screen player-screen" aria-label="Lionel Messi profile"><div class="player-content"><div class="player-hero">'+img(ASSET+'player-argentina-backdrop.png','flag-backdrop','Argentina flag with FIFA World Cup 2026 emblem')+
      '<div class="player-portrait">'+img(ASSET+'player-messi-portrait.png','','Lionel Messi')+'</div><h1 class="player-name-overlay" style="margin:0"><span>LIONEL</span><strong>MESSI</strong></h1></div>'+
      nav(roundButton('roster-3-imgFrame21.svg','argentina','Back to Argentina squad','left'),roundButton('player-statistics.svg','stats','View match statistics','right',true))+
      '<div class="player-actions">'+roundButton('player-timer.svg','matches','Select a recent match')+roundButton('player-home.svg','teams','Return to teams')+roundButton('player-view-in-ar.svg','model','View Lionel Messi 3D model')+'</div>'+
      '<div class="match-track" id="match-track" tabindex="0" aria-label="Recent matches, swipe left or right">'+matches.map(matchCard).join('')+'</div>'+
      '<div class="match-pagination" role="group" aria-label="Choose match">'+matches.map(function(m,i){return '<button class="match-dot'+(state.match===i?' active':'')+'" type="button" data-action="select-match" data-index="'+i+'" aria-label="Match '+(i+1)+': '+m.home+' vs '+m.away+'" aria-pressed="'+(state.match===i)+'"></button>';}).join('')+'</div>'+
      '<p class="match-help" id="match-help">RECENT MATCHES · '+(state.match+1)+' / 3 · SWIPE TO EXPLORE</p></div></section>';
    setupCarousel();
  }
  function updateMatch(index){
    index=Math.max(0,Math.min(2,index));state.match=index;
    document.querySelectorAll('.match-dot').forEach(function(dot,i){dot.classList.toggle('active',i===index);dot.setAttribute('aria-pressed',String(i===index));});
    const help=document.getElementById('match-help');if(help)help.textContent='RECENT MATCHES · '+(index+1)+' / 3 · SWIPE TO EXPLORE';
  }
  function selectMatch(index){
    const track=document.getElementById('match-track');
    if(!track)return;
    updateMatch(index);
    const left=state.match*track.clientWidth;
    carouselTarget=Math.abs(track.scrollLeft-left)>1?state.match:null;
    track.scrollTo({left,behavior:'smooth'});
  }
  function setupCarousel(){
    const track=document.getElementById('match-track');
    carouselTarget=null;
    track.scrollTo({left:state.match*track.clientWidth,behavior:'instant'});
    let raf=0,drag=null,blockClick=false;
    track.addEventListener('scroll',function(){
      if(raf)return;
      raf=requestAnimationFrame(function(){
        raf=0;
        if(!track.isConnected||!track.clientWidth)return;
        // An intermediate scroll position must not replace the chosen match.
        if(carouselTarget!==null&&Math.abs(track.scrollLeft-carouselTarget*track.clientWidth)>1)return;
        carouselTarget=null;
        updateMatch(Math.round(track.scrollLeft/track.clientWidth));
      });
    },{passive:true});
    track.addEventListener('wheel',function(){carouselTarget=null;},{passive:true});
    track.addEventListener('keydown',function(e){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();selectMatch(state.match+(e.key==='ArrowRight'?1:-1));}});
    track.addEventListener('pointerdown',function(e){
      if(e.button!==0||e.target.closest('button'))return;
      carouselTarget=null;
      if(e.pointerType!=='mouse')return;
      drag={x:e.clientX,start:track.scrollLeft,moved:false};track.setPointerCapture(e.pointerId);track.classList.add('dragging');
    });
    track.addEventListener('pointermove',function(e){
      if(!drag)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>4)drag.moved=true;track.scrollLeft=drag.start-dx;
    });
    function finish(e){
      if(!drag)return;const dx=e.clientX-drag.x;const startIndex=Math.round(drag.start/track.clientWidth);
      const next=Math.abs(dx)>40?startIndex+(dx<0?1:-1):startIndex;blockClick=drag.moved;drag=null;track.classList.remove('dragging');selectMatch(next);setTimeout(function(){blockClick=false;},0);
    }
    track.addEventListener('pointerup',finish);track.addEventListener('pointercancel',finish);
    track.addEventListener('click',function(e){if(blockClick){e.preventDefault();e.stopPropagation();}},true);
  }
  function modelControl(icon,label,control,pressed){
    const pressedAttribute=pressed===undefined?'':' aria-pressed="'+pressed+'"';
    return '<button class="circle-button model-appearance-button" type="button" '+control+' aria-label="'+label+'" title="'+label+'"'+pressedAttribute+' aria-controls="model-stage">'+
      img(ASSET+icon,'','',18,18)+'</button>';
  }
  function renderModel(){
    const modes = ['Raw Mesh','Transferred Mesh','3D Gaussian Splatting'];
    app.innerHTML='<section class="screen model-screen" aria-label="3D player model">'+nav(roundButton('model-back.svg','messi','Back to Messi profile','left'))+
      '<div class="model-tabs" role="tablist" aria-label="Model render modes">'+modes.map((label,i) => '<button type="button" role="tab" class="model-tab'+(i===0?' active':'')+'" aria-selected="'+(i===0)+'" aria-controls="model-stage">'+label+'</button>').join('')+'</div>'+
      '<div class="model-stage" id="model-stage" role="tabpanel" tabindex="0" aria-busy="true" aria-label="Interactive player model"></div>'+
      '<div class="model-feedback" data-state="loading">'+
      '<span class="model-feedback-copy" role="status">Loading model…</span>'+
      '<progress class="model-progress" max="100" value="0" aria-label="Model loading progress"></progress>'+
      '<span class="model-progress-text" aria-hidden="true">0%</span></div>'+
      '<fieldset class="model-appearance" aria-label="Model display controls" disabled>'+
      modelControl('model-reset.svg?v=9','Reset model','data-reset-model')+
      modelControl('model-white.svg','White model','data-appearance="white"',false)+
      modelControl('model-wireframe.svg?v=9','Wireframe','data-appearance="wireframe"',false)+
      modelControl('model-environment.svg','Environment light','data-environment-light',false)+'</fieldset>'+
      '<div class="model-information"><dl aria-label="Model information">'+
      '<div><dt>Player ID</dt><dd>627233654</dd></div>'+
      '<div><dt>Mesh</dt><dd data-field="asset">—</dd></div>'+
      '<div><dt>Vertices</dt><dd data-field="vertices">—</dd></div>'+
      '<div><dt>Faces</dt><dd data-field="faces">—</dd></div>'+
      '<div><dt>FOV</dt><dd data-field="fov">—</dd></div>'+
      '<div><dt>FPS</dt><dd data-field="fps">—</dd></div></dl></div></section>';
    modelSession = new AbortController();
    const {signal} = modelSession;
    import('./models/stage.js?v=9').then(({mountStage}) => {
      if (!signal.aborted) mountStage(app.querySelector('.model-screen'),signal);
    }).catch(() => {
      if (signal.aborted) return;
      app.querySelector('#model-stage').setAttribute('aria-busy','false');
      app.querySelector('.model-feedback').dataset.state='error';
      app.querySelector('.model-feedback-copy').textContent='Could not open the 3D viewer. Reload to retry.';
    });
  }
  function showSheet(title,body){
    lastFocus=document.activeElement;
    overlay.innerHTML='<div class="sheet-overlay" data-dismiss="true"><section class="sheet" role="dialog" aria-modal="true" aria-label="'+title+'"><div class="sheet-handle"></div><div class="sheet-title"><h2>'+title+'</h2><button type="button" class="sheet-close" data-action="close-sheet" aria-label="Close">×</button></div>'+body+'</section></div>';
    overlay.querySelector('.sheet-close').focus();
  }
  function closeSheet(){
    if(!overlay.innerHTML)return;
    overlay.innerHTML='';
    if(lastFocus&&lastFocus.isConnected)lastFocus.focus({preventScroll:true});
  }
  function showStats(index){
    const m=matches[index==null?state.match:Number(index)];
    showSheet('MATCH STATISTICS','<p class="sheet-subtitle">'+m.home+' '+m.score+' '+m.away+'<br>'+m.date+' · GMT-4</p><dl class="stats-rows">'+m.metrics.map(function(v,i){return '<dt>'+metricLabels[i]+'</dt><dd>'+v+'</dd>';}).join('')+'</dl><p class="sheet-note">Sample match data for this interactive preview.</p>');
  }
  function showMatches(){
    showSheet('RECENT MATCHES',matches.map(function(m,i){return '<button type="button" class="sheet-link'+(state.match===i?' selected':'')+'" data-action="pick-match" data-index="'+i+'">'+m.home+' '+m.score+' '+m.away+'<small>'+m.date+'</small></button>';}).join(''));
  }
  document.addEventListener('click',function(e){
    if(e.target.dataset.dismiss==='true'){closeSheet();return;}
    const button=e.target.closest('[data-action]');if(!button)return;
    const action=button.dataset.action;
    if(['teams','argentina','messi','model'].includes(action))go(action);
    else if(action==='menu')showSheet('FIFA PLAYER', '<button type="button" class="sheet-link" data-action="teams">Teams<small>FIFA World Cup 2026™</small></button><button type="button" class="sheet-link" data-action="argentina">Argentina<small>Explore the squad</small></button><button type="button" class="sheet-link" data-action="messi">Lionel Messi<small>Recent match performance</small></button>');
    else if(action==='stats')showStats(button.dataset.matchIndex);
    else if(action==='matches')showMatches();
    else if(action==='select-match')selectMatch(Number(button.dataset.index));
    else if(action==='pick-match'){closeSheet();selectMatch(Number(button.dataset.index));}
    else if(action==='close-sheet')closeSheet();
  });
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){if(overlay.innerHTML)closeSheet();else if(state.route==='model')go('messi');else if(state.route==='messi')go('argentina');else if(state.route==='argentina')go('teams');}
    if(e.key==='Tab'&&overlay.innerHTML){
      const focusable=Array.from(overlay.querySelectorAll('button,[href],input,[tabindex="0"]'));
      if(!focusable.length)return;
      if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable[focusable.length-1].focus();}
      else if(!e.shiftKey&&document.activeElement===focusable[focusable.length-1]){e.preventDefault();focusable[0].focus();}
    }
  });
  document.getElementById('restart-preview').addEventListener('click',function(){state.query='';state.teamsScroll=0;state.rosterScroll=0;state.match=0;go('teams');});
  window.addEventListener('popstate',function(){rememberScroll();closeSheet();state.route=location.hash.slice(1)||'teams';render();});
  window.addEventListener('resize',function(){const track=document.getElementById('match-track');if(track)track.scrollTo({left:state.match*track.clientWidth,behavior:'instant'});});
  const initial=location.hash.slice(1);
  state.route=['teams','argentina','messi','model'].includes(initial)?initial:'teams';
  history.replaceState({route:state.route},'','#'+state.route);
  render();
})();
