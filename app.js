(function(){
  'use strict';
  const app = document.getElementById('app');
  const phone = document.getElementById('phone');
  const overlay = document.getElementById('overlay-root');
  const caption = document.getElementById('preview-caption');
  const announce = document.getElementById('announcement');
  const ASSET = 'assets/';
  const countries=[
    ['jo','Jordan','约旦'],['de','Germany','德国'],['fr','France','法国'],
    ['cz','Czechia','捷克'],['hr','Croatia','克罗地亚'],['ba','Bosnia And Herzegovina','波黑'],
    ['be','Belgium','比利时'],['at','Austria','奥地利'],['eng','England','英格兰'],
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
  const screenRoutes = ['welcome','sign-in','teams','argentina','messi','model','poster'];
  const state={route:'welcome',query:'',teamsScroll:0,rosterScroll:0,match:0};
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
    return '<nav class="nav" aria-label="App navigation">'+(left||'')+'<button type="button" class="brand-home" data-action="welcome" aria-label="Back to login" title="Back to login">'+img(ASSET+'list1-imgFifaLogo.svg','logo','FIFA',68,22)+'</button>'+(right||'')+'</nav>';
  }
  function emblem(){
    return '<div class="emblem" role="img" aria-label="FIFA World Cup 2026">'+img(ASSET+'list1-imgWorldCupEmblem.png','','')+'</div>';
  }
  function flag(code,cls){
    const src=window.FLAG_ASSETS?.[code];
    return '<div class="'+cls+'" aria-hidden="true"'+(src?'':' data-missing-flag="'+code+'"')+'>'+(src?img(src,'',''):'')+'</div>';
  }
  function atlasClip(cls,width,height,left,top,extra){
    return '<div class="atlas-clip '+cls+'" '+(extra||'')+'>'+img(ASSET+'player-performance-atlas.png','','').replace('<img ','<img style="width:'+width+';height:'+height+';left:'+left+';top:'+top+';" ')+'</div>';
  }
  function rememberScroll(){
    const list=document.querySelector('.teams-list');if(list)state.teamsScroll=list.scrollTop;
    const roster=document.querySelector('.roster-scroll');if(roster)state.rosterScroll=roster.scrollTop;
  }
  function go(route,replace){
    const previous = state.route;
    rememberScroll();closeSheet();state.route=route;
    const url='#'+route;
    const entry = {route};
    if (route === 'poster' && previous === 'model') {
      const tab = app.querySelector('[data-model-key][aria-selected="true"]');
      const material = app.querySelector('[data-appearance][aria-pressed="true"]');
      const modelView = {key: tab.dataset.modelKey, appearance: material?.dataset.appearance || 'default'};
      history.replaceState({...history.state, route: previous, modelView}, '');
      Object.assign(entry, {fromModel: true, modelView});
    }
    if(replace)history.replaceState(entry,'',url);else history.pushState(entry,'',url);
    render();
  }
  let viewerSession, matchFlowSession, matchFlowAPI, welcomeSession;
  let matchFlowView, matchFlowIndex;
  const flowRoutes = ['statistics','replay','highlights'];
  function closeMatchFlow(){matchFlowSession?.abort();matchFlowSession=null;matchFlowAPI=null;matchFlowView=null;app.inert=false;}
  function render(){
    welcomeSession?.abort();welcomeSession=null;
    closeMatchFlow();
    viewerSession?.abort();
    viewerSession = null;
    phone.dataset.route=state.route;
    if(state.route==='welcome')renderWelcome();
    else if(state.route==='sign-in')renderSignIn();
    else if(state.route==='argentina')renderRoster();
    else if(state.route==='messi')renderPlayer();
    else if(state.route==='model')renderModel();
    else if(state.route==='poster')renderPoster();
    else{state.route='teams';renderTeams();}
    const labels={welcome:'FIFA Player App · Welcome', 'sign-in':'Local sign-in preview · no credentials are sent',teams:'Teams · scroll down to Argentina',argentina:'Argentina · select Messi in Attackers',messi:'Lionel Messi · swipe between three matches',model:'3D model · drag to rotate · pinch to zoom',poster:'Lionel Messi · interactive player poster'};
    caption.textContent=labels[state.route];
    announce.textContent={welcome:'Welcome to the FIFA Player App','sign-in':'Sign in',teams:'Teams',argentina:'Argentina squad',messi:'Lionel Messi, recent matches',model:'Interactive 3D model',poster:'Lionel Messi player poster'}[state.route];
  }
  function renderWelcome(){
    app.innerHTML='<section class="screen welcome-screen" aria-label="FIFA Player App welcome">' +
      '<div class="welcome-motion" aria-label="Blue particle footballer performing a bicycle kick and dissolving"><img id="welcome-poster" src="assets/welcome-actor-first-frame.jpg" alt="" width="1206" height="1411"><video id="welcome-video" muted loop playsinline preload="none" aria-hidden="true"></video></div>'+
      '<div class="welcome-brand">'+img(ASSET+'login-fifa-white.svg','','FIFA',68,22)+'</div>'+
      '<div class="welcome-content"><div class="welcome-copy"><h1>WELCOME</h1><p>The FIFA Player App provides you with all your official FIFA Football data in one single place.</p></div><button type="button" class="welcome-login" data-action="sign-in">LOGIN</button></div></section>';
    welcomeSession=new AbortController();const {signal}=welcomeSession;
    import('./welcome-motion.js?v=19').then(({mountWelcomeMotion})=>{
      if(!signal.aborted)mountWelcomeMotion(app.querySelector('#welcome-video'),app.querySelector('#welcome-poster'),signal);
    }).catch(()=>{});
  }
  function renderSignIn(){
    app.innerHTML='<section class="screen signin-screen" aria-label="Sign in">' +
      '<div class="signin-panel"><button type="button" class="signin-return" data-action="welcome">Back to welcome</button><div class="signin-main"><form class="signin-form" novalidate><div class="signin-logo">'+img(ASSET+'login-fifa-blue.svg','','FIFA',134,44)+'</div><h1>Sign in</h1>'+
      '<label class="sr-only" for="signin-email">Email</label><input id="signin-email" name="email" type="email" value="test@fifa.org" placeholder="Email" autocomplete="email" required aria-describedby="signin-message">'+
      '<button type="button" class="signin-recovery" data-signin-help="recovery">Can’t access your account?</button><p class="signin-message" id="signin-message" role="status" hidden></p><div class="signin-next-row"><button type="submit" class="signin-next">Next</button></div>'+
      '<div class="signin-notice"><p>Welcome to the FIFA Azure Portal sign-in<br>page.</p><p>FIFA employees: Sign in with your fifa.org<br>email address and regular password.</p></div></form>'+
      '<button type="button" class="signin-options" data-signin-help="options">'+img(ASSET+'login-key.svg','','',26,26)+'<span>Sign-in options</span></button></div>'+
      '<footer class="signin-footer"><button type="button" data-signin-help="terms">Terms of use</button><button type="button" data-signin-help="privacy">Privacy &amp; cookies</button><button type="button" class="signin-more" data-signin-help="more" aria-label="More sign-in information">'+img(ASSET+'login-more.svg','','',18.4404,2.44043)+'</button></footer></div></section>';
    const form=app.querySelector('.signin-form'),email=app.querySelector('#signin-email'),message=app.querySelector('#signin-message');
    form.addEventListener('submit',e=>{
      e.preventDefault();
      if(!email.value.trim()||!email.validity.valid){message.hidden=false;message.textContent='Enter a valid email address.';email.setAttribute('aria-invalid','true');email.focus();return;}
      email.value='';go('teams');
    });
    email.addEventListener('input',()=>{email.removeAttribute('aria-invalid');message.hidden=true;});
    for(const button of app.querySelectorAll('[data-signin-help]'))button.addEventListener('click',()=>{
      const titles={recovery:'ACCOUNT HELP',options:'SIGN-IN OPTIONS',terms:'TERMS OF USE',privacy:'PRIVACY & COOKIES',more:'LOCAL DEMO'};
      showSheet(titles[button.dataset.signinHelp],'<p class="sheet-subtitle">This local preview does not authenticate accounts or send credentials. Enter a valid email address and select Next to explore the demo.</p>');
    });
  }
  function renderTeams(){
    app.innerHTML='<section class="screen teams-screen" aria-label="Teams">'+
      nav(roundButton('list1-imgDensityMedium.svg','menu','Open menu','left'),roundButton('login-return.svg','welcome','Back to login','right'))+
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
      return '<'+tag+' class="team-card'+(interactive?' selectable':'')+'"'+(interactive?' type="button" data-action="argentina" aria-label="Argentina, view squad"':'')+' data-country="'+c[0]+'"><div class="team-image-area">'+flag(c[0],'flag-slot')+'</div><span class="team-label'+(c[0]==='ba'?' long':'')+'">'+c[1]+'</span></'+tag+'>';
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
      '<div class="match-scoreline"><div class="match-team">'+flag(m.homeCode,'match-flag')+'<span class="match-team-name">'+m.home+'</span></div><strong class="score">'+m.score+'</strong><div class="match-team">'+flag(m.awayCode,'match-flag')+'<span class="match-team-name">'+m.away+'</span></div></div>'+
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
  function renderModel(){
    const posterButton = roundButton('poster-entry.svg','poster','Open player poster','right poster-entry',true);
    viewerSession = new AbortController();
    window.mountDemoModel(app,nav(roundButton('model-back.svg','messi','Back to Messi profile','left'),posterButton),viewerSession.signal, history.state?.modelView);
  }
  function renderPoster() {
    app.innerHTML = `<section class="screen poster-screen" aria-label="Player poster">
      <header class="poster-nav">
        ${roundButton('model-back.svg','close-poster','Back to 3D model')}
        <button class="circle-button yellow poster-capture" type="button" data-capture-poster aria-label="Capture poster" disabled>
          ${img(ASSET+'poster-capture.svg','','',18,18)}
        </button>
        <p class="poster-capture-status" role="status" data-capture-status></p>
      </header>
      <div class="poster-content"><p role="status">Loading player poster…</p></div>
    </section>`;
    viewerSession = new AbortController();
    const {signal} = viewerSession;
    const screen = app.firstElementChild;
    const modelView = history.state?.modelView;
    import('./poster.js?v=48-pan').then(({mountPlayerPoster}) => {
      if (!signal.aborted) mountPlayerPoster(screen, signal, modelView);
    }).catch(() => {
      if (!signal.aborted) screen.querySelector('.poster-content').textContent = 'Could not open the player poster. Reload to retry.';
    });
  }
  function closePoster() {
    const panel = app.querySelector('.poster-panel[open]');
    if (panel) {
      panel.close();
      return;
    }
    if (history.state?.fromModel) history.back();
    else go('model', true);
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
  function writeFlowLocation(view){
    const previous = location.hash.slice(1);
    matchFlowView=view;
    if(previous===view)return;
    const ascending=view==='messi'||(view==='statistics'&&flowRoutes.includes(previous));
    if(ascending && history.state?.parent===view){history.back();return;}
    const next={route:view,match:matchFlowIndex};
    if(ascending)history.replaceState(next,'','#'+view);
    else history.pushState({...next,parent:previous},'','#'+view);
  }
  function recordReplayFullscreen(expanded){
    if(location.hash!=='#replay')return;
    // A Back gesture should collapse the landscape player before leaving the replay.
    if(expanded && !history.state?.replayFullscreen){
      history.pushState({...history.state,route:'replay',match:matchFlowIndex,replayFullscreen:true},'',location.href);
    }else if(!expanded && history.state?.replayFullscreen){
      history.back();
    }
  }
  function showStats(index,initialView='statistics',fromLocation=false){
    closeMatchFlow();
    matchFlowIndex=index==null?state.match:Number(index);
    const match=matches[matchFlowIndex];
    matchFlowView=initialView;
    if(!fromLocation)writeFlowLocation(initialView);
    const returnFocus=document.activeElement;
    const root=document.createElement('div');phone.append(root);
    const session=matchFlowSession=new AbortController();
    app.inert=true;
    import('./replay.js?v=50-phone-replay').then(({mountMatchFlow})=>{
      if(session.signal.aborted){root.remove();return;}
      matchFlowAPI=mountMatchFlow(root,{match,signal:session.signal,onViewChange:writeFlowLocation,onFullscreenChange:recordReplayFullscreen,onClose:()=>{
        writeFlowLocation('messi');
        closeMatchFlow();returnFocus?.focus({preventScroll:true});
      }});
      if(matchFlowView!=='statistics')matchFlowAPI.setView(matchFlowView);
    }).catch(()=>{
      if(session.signal.aborted)return;
      closeMatchFlow();
      history.replaceState({route:'messi'},'','#messi');
      showSheet('REPLAY UNAVAILABLE','<p>Could not open the replay. Close this message and try again.</p>');
    });
    session.signal.addEventListener('abort',()=>root.remove(),{once:true});
  }
  function showMatches(){
    showSheet('RECENT MATCHES',matches.map(function(m,i){return '<button type="button" class="sheet-link'+(state.match===i?' selected':'')+'" data-action="pick-match" data-index="'+i+'">'+m.home+' '+m.score+' '+m.away+'<small>'+m.date+'</small></button>';}).join(''));
  }
  document.addEventListener('click',function(e){
    if(e.target.dataset.dismiss==='true'){closeSheet();return;}
    const button=e.target.closest('[data-action]');if(!button)return;
    const action=button.dataset.action;
    if(screenRoutes.includes(action))go(action);
    else if(action==='close-poster')closePoster();
    else if(action==='menu')showSheet('FIFA PLAYER', '<button type="button" class="sheet-link" data-action="teams">Teams<small>FIFA World Cup 2026™</small></button><button type="button" class="sheet-link" data-action="argentina">Argentina<small>Explore the squad</small></button><button type="button" class="sheet-link" data-action="messi">Lionel Messi<small>Recent match performance</small></button><button type="button" class="sheet-link" data-action="welcome">Back to login<small>Return to the welcome screen</small></button>');
    else if(action==='stats')showStats(button.dataset.matchIndex);
    else if(action==='matches')showMatches();
    else if(action==='select-match')selectMatch(Number(button.dataset.index));
    else if(action==='pick-match'){closeSheet();selectMatch(Number(button.dataset.index));}
    else if(action==='close-sheet')closeSheet();
  });
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){
      if(matchFlowSession){e.preventDefault();matchFlowAPI?.back();return;}
      if(overlay.innerHTML)closeSheet();
      else if(state.route==='poster'&&!app.querySelector('.poster-panel[open]'))closePoster();
      else if(state.route==='model')go('messi');
      else if(state.route==='messi')go('argentina');
      else if(state.route==='argentina')go('teams');
      else if(state.route==='sign-in')go('welcome');
    }
    if(e.key==='Tab'&&overlay.innerHTML){
      const focusable=Array.from(overlay.querySelectorAll('button,[href],input,[tabindex="0"]'));
      if(!focusable.length)return;
      if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable[focusable.length-1].focus();}
      else if(!e.shiftKey&&document.activeElement===focusable[focusable.length-1]){e.preventDefault();focusable[0].focus();}
    }
  });
  document.getElementById('restart-preview').addEventListener('click',function(){state.query='';state.teamsScroll=0;state.rosterScroll=0;state.match=0;go('welcome');});
  function readLocation(){
    const route=location.hash.slice(1)||'welcome';
    if(flowRoutes.includes(route)){
      const saved=history.state?.match;
      const index=Number.isInteger(saved)&&matches[saved]?saved:state.match;
      if(matchFlowSession && index===matchFlowIndex){
        matchFlowView=route;
        if(route==='replay')matchFlowAPI?.exitFullscreen?.();
        matchFlowAPI?.setView(route);
        return;
      }
      state.route='messi';state.match=index;
      render();showStats(index,route,true);
      return;
    }
    if(route==='messi' && state.route==='messi' && app.querySelector('.player-screen')){
      closeMatchFlow();return;
    }
    state.route=screenRoutes.includes(route)?route:'welcome';
    if(state.route!==route)history.replaceState({route:state.route},'','#'+state.route);
    render();
  }
  window.addEventListener('popstate',function(){rememberScroll();closeSheet();readLocation();});
  const desktopPointer = matchMedia('(pointer: fine)');
  function updatePreviewLayout(){
    const {innerWidth,outerWidth}=window;
    const fullscreen=document.fullscreenElement||document.webkitFullscreenElement;
    // Chrome expands the CSS viewport on zoom-out, while the desktop window keeps its width.
    const fit=desktopPointer.matches && window.top===window && !fullscreen
      && outerWidth>0 && outerWidth<=520 && innerWidth>520;
    document.body.toggleAttribute('data-narrow-preview',fit);
    if(fit) document.body.style.setProperty('--preview-max-width',`${440*innerWidth/outerWidth}px`);
    else document.body.style.removeProperty('--preview-max-width');
  }
  window.addEventListener('resize',function(){
    updatePreviewLayout();
    const track=document.getElementById('match-track');
    if(track)track.scrollTo({left:state.match*track.clientWidth,behavior:'instant'});
  });
  document.addEventListener('fullscreenchange',updatePreviewLayout);
  document.addEventListener('webkitfullscreenchange',updatePreviewLayout);
  updatePreviewLayout();
  if(!location.hash)history.replaceState({route:'welcome'},'','#welcome');
  readLocation();
})();
