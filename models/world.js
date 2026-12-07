import { annotationColor, createAnnotationBatch } from './annotations.js?v=33-depth';

// Shared metre-based world and canonical right-handed inspection camera.
export const inspectionCamera = Object.freeze({direction:[.85,.50,1.55],distance:1.42,targetX:-.08,targetHeight:.65});
export function gridSegments(size = 6, step = .2) {
  const segments = [];
  const opacity = (p,major) => (major?.5:.22) * Math.pow(Math.max(0,1-Math.pow(Math.max(Math.abs(p[0]),Math.abs(p[2]))/size,2)),2);
  const add = (a,b,major) => segments.push({a,b,major,alphaA:opacity(a,major),alphaB:opacity(b,major)});
  for(let i=-size/step;i<=size/step;i++) {
    const n=i*step,major=i%5===0;
    for(let k=-size;k<size;k+=.4) {
      add([n,0,k],[n,0,Math.min(size,k+.4)],major);
      add([k,0,n],[Math.min(size,k+.4),0,n],major);
    }
  }
  return segments;
}

export function worldFloorCanvas() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(128,128,0,128,128,126);
  gradient.addColorStop(0,'rgba(255,255,255,.9)');gradient.addColorStop(.28,'rgba(255,255,255,.68)');gradient.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,256,256);return canvas;
}

export function contactShadowCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128,128,10,128,128,126);
  gradient.addColorStop(0,'rgba(0,3,9,.66)');
  gradient.addColorStop(.4,'rgba(0,3,9,.30)');
  gradient.addColorStop(1,'rgba(0,3,9,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,256,256);
  return canvas;
}

export function createWorldOverlay(canvas, dimensions, project, [crownX, crownZ], attachAnnotations) {
  const {height:h, width:w, depth:d} = dimensions;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  svg.classList.add('world-annotations');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('hidden','');
  canvas.after(svg);
  const elements = [];
  const geometry = [];
  const labelSpecs = [];
  const summary = canvas.closest('.model-screen')?.querySelector('.scale-summary');
  let measurement;
  const clamp=value=>Math.max(0,Math.min(1,value));
  const ease=value=>1-Math.pow(1-clamp(value),3);
  const make = (tag,attrs) => {
    const el = document.createElementNS(ns,tag);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    svg.append(el);
    return el;
  };
  const line = (a,b,color,dashed=false,kind=dashed?'bounds':'ruler') => {
    const ink = annotationColor(color);
    const axis = kind === 'axis';
    // Lift the ground markings a few millimetres clear of the grid.
    const lift = ([x,y,z]) => [x, y === 0 ? .006 : y, z];
    const start = lift(a), end = lift(b);
    geometry.push(({elapsed}) => {
      const p=project(start),q=project(end);
      if (!inDepth(p) || !inDepth(q)) return;
      const progress=ease((elapsed-(kind==='bounds'?150:0))/(kind==='axis'?780:1050));
      const tip={x:p.x+(q.x-p.x)*progress,y:p.y+(q.y-p.y)*progress,z:p.z+(q.z-p.z)*progress};
      batch.stroke(p,tip,ink,axis?1.5:1.2,dashed);
      if (!axis || !progress) return;
      const length=Math.hypot(q.x-p.x,q.y-p.y);
      if (!length) return;
      const dx=(q.x-p.x)/length,dy=(q.y-p.y)/length;
      const size=Math.min(7,length*progress), wing=size/2;
      const z=tip.z+(p.z-q.z)*size/length;
      const opacity=clamp(progress*3);
      batch.stroke({x:tip.x-dx*size-dy*wing,y:tip.y-dy*size+dx*wing,z},tip,ink,1.5,false,opacity);
      batch.stroke({x:tip.x-dx*size+dy*wing,y:tip.y-dy*size-dx*wing,z},tip,ink,1.5,false,opacity);
    });
  };
  function inDepth(point) { return point.z >= -1 && point.z <= 1; }
  function placeText(p, offset, anchor) {
    let x=p.x+offset[0],y=p.y+offset[1],align=anchor;
    if(anchor==='start'&&x>canvas.clientWidth-75){x=p.x-9;align='end';}
    else if(anchor==='end'&&x<65){x=p.x+9;align='start';}
    x=Math.max(9,Math.min(canvas.clientWidth-9,x));
    y=Math.max(safeTop()+12,Math.min(canvas.clientHeight-20,y));
    return { x,y,z:p.z,align };
  }
  const text = (point,copy,color,offset=[0,0],anchor='middle',type='',metric) => {
    const el = make('text',{fill:color,'text-anchor':anchor,class:type});
    el.textContent = copy;
    if(metric)el.dataset.metric=metric;
    elements.push(({elapsed, values}) => {
      if(metric && el.textContent !== values[metric])el.textContent=values[metric];
      el.style.opacity=String(clamp((elapsed-270)/450));
      const {x,y,align}=placeText(project(point),offset,anchor);
      el.setAttribute('text-anchor',align);el.setAttribute('x',x);el.setAttribute('y',y);
    });
  };
  const axisText = (point,copy,color,offset,anchor='middle',tick=false) => {
    const index=labelSpecs.push({copy,color,size:tick?9:11,weight:tick?400:600})-1;
    geometry.push(({elapsed}) => {
      const p=project(point);
      if (!inDepth(p)) return;
      const label=placeText(p,offset,anchor);
      batch.label(index,label,label.align,clamp((elapsed-270)/450));
    });
  };
  const gold='#f5d484', cyan='#8be0d4', blue='#9bbefb';
  const x0=-w/2, x1=w/2, z0=-d/2, z1=d/2;
  // The stance box is measured from transformed geometry, never the display camera.
  const corners = [[x0,0,z0],[x1,0,z0],[x1,0,z1],[x0,0,z1]];
  for(let i=0;i<4;i++) {
    const a=corners[i], b=corners[(i+1)%4];
    line(a,b,'#93c1d855',true);
    line([a[0],h,a[2]],[b[0],h,b[2]],'#93c1d855',true);
    line(a,[a[0],h,a[2]],'#93c1d84d',true);
  }
  const hx=x1+.2, hz=z0;
  line([hx,0,hz],[hx,h,hz],gold);
  for(const y of [0,h]) {
    line([hx-.045,y,hz],[hx+.045,y,hz],gold);
    line([x1,y,z0],[hx,y,hz],'#f5d48466',true);
  }
  text([hx,h*.58,hz],h.toFixed(2)+' m',gold,[9,0],'start','dimension-value','height');
  text([hx,h*.58,hz],'HEIGHT',gold,[9,16],'start','dimension-name');
  const wz=z1+.18;
  line([x0,0,wz],[x1,0,wz],cyan);
  for(const x of [x0,x1]) line([x,0,wz-.045],[x,0,wz+.045],cyan);
  text([0,0,wz],w.toFixed(2)+' m',cyan,[0,22],'middle','dimension-value','width');
  const dx=x0-.18;
  line([dx,0,z0],[dx,0,z1],blue);
  for(const z of [z0,z1]) line([dx-.045,0,z],[dx+.045,0,z],blue);
  text([dx,0,0],d.toFixed(2)+' m',blue,[-10,0],'end','dimension-value','depth');
  const origin=[x0-.22,0,z1+.14];
  const [ox,,oz]=origin;
  const axes=[{end:[ox+1.4,0,oz],color:cyan,name:'+X'},
    {end:[ox,Math.ceil(h/.2)*.2+.1,oz],color:gold,name:'+Y'},
    {end:[ox,0,oz-1.2],color:blue,name:'−Z'}];
  for(const {end,color,name} of axes) {line(origin,end,color,false,'axis');axisText(end,name,color,[0,-9]);}
  axisText(origin,'0','#b4c8d8',[-9,14]);
  for(let y=.2;y<h+.1;y+=.2) {
    line([ox-.025,y,oz],[ox+.025,y,oz],'#f5d48488');
    if(Math.round(y*10)%4===0) axisText([ox,y,oz],y.toFixed(1),'#cfbd92',[-8,4],'end',true);
  }
  // The four corners expand from the crown, then travel down together in world space.
  const sweep=make('polygon',{fill:'#8be0d424',stroke:'#8be0d4','stroke-width':1.25,class:'measurement-sweep'});
  const seed=make('circle',{r:3.4,fill:'#baf9f2',class:'measurement-seed'});
  const points=[...corners,...corners.map(a=>[a[0],h,a[2]])].map(point=>({point,el:make('circle',{r:2.2,fill:'#b3eeed',class:'measurement-landmark'})}));
  const batch=createAnnotationBatch(labelSpecs,(geometry.length+2*axes.length)*6);
  const annotations=attachAnnotations(batch);
  let visible=false,topInset=0,geometryElapsed;

  function safeTop() {return topInset;}
  function update(next) {
    if (!visible || !canvas.clientWidth || !canvas.clientHeight) return false;
    if (next) measurement = next;
    if (!measurement) return false;
    const {elapsed, complete, spread, planeHeight, crownOpacity, planeOpacity} = measurement;
    svg.dataset.measureState = complete ? 'ready' : 'scanning';
    topInset = summary && !summary.hidden
      ? Math.max(0, summary.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top + 6)
      : 0;
    svg.setAttribute('viewBox', `0 0 ${canvas.clientWidth} ${canvas.clientHeight}`);
    svg.style.clipPath = `inset(${safeTop()}px 0 0)`;
    const progress = Math.min(elapsed, 1200);
    const redraw = !next || progress !== geometryElapsed;
    if (redraw) {
      geometryElapsed = progress;
      batch.begin(canvas.clientWidth, canvas.clientHeight);
      for (const paint of geometry) paint(measurement);
      annotations.update(batch.count, 1 - 2 * topInset / canvas.clientHeight);
    }
    for (const updateElement of elements) updateElement(measurement);
    sweep.style.display = planeOpacity > 0 ? '' : 'none';
    if (planeOpacity > 0) {
      const projectedCorners = corners.map(([x, , z]) => {
        const p = project([
          crownX + (x - crownX) * spread,
          planeHeight,
          crownZ + (z - crownZ) * spread
        ]);
        return `${p.x},${p.y}`;
      });
      sweep.setAttribute('points', projectedCorners.join(' '));
      sweep.style.opacity = String(planeOpacity);
    }
    seed.style.display = crownOpacity > 0 ? '' : 'none';
    if (crownOpacity > 0) {
      const p = project([crownX, h, crownZ]);
      seed.setAttribute('cx', p.x);
      seed.setAttribute('cy', p.y);
      seed.style.opacity = String(crownOpacity);
    }
    for (const {point, el} of points) {
      const p = project(point);
      el.setAttribute('cx', p.x);
      el.setAttribute('cy', p.y);
      el.style.opacity = String(clamp(elapsed / 900) * .65);
    }
    return redraw;
  }
  return {
    update,
    setVisible(value) {
      visible = value;
      measurement = undefined;
      geometryElapsed = undefined;
      annotations.setVisible(value);
      svg.toggleAttribute('hidden', !value);
    },
    dispose() {
      annotations.dispose();
      svg.remove();
    }
  };
}
