// Animate the supplied Figma particle athlete through an articulated bicycle-kick cycle.
const W=402,H=489,DURATION=8.8;
const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
const mix=(a,b,t)=>a+(b-a)*t;
const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
// Joint order: pelvis, chest, neck, crown, chin, two arm chains, two leg chains.
const kick=[[137,366],[238,393],[266,376],[280,326],[280,370],[312,434],[395,475],[189,433],[101,415],[145,231],[166,126],[167,42],[81,287],[-28,274],[-55,284]];
const standing=[[201,255],[201,137],[201,111],[201,62],[201,103],[262,200],[308,276],[140,200],[94,276],[224,340],[230,420],[246,437],[179,340],[172,420],[157,438]];
const windup=[[201,282],[213,163],[215,137],[218,89],[216,130],[251,167],[271,124],[171,170],[153,138],[230,350],[234,420],[249,438],[177,349],[168,420],[150,438]];
const airborne=[[183,285],[235,240],[258,215],[272,172],[267,212],[282,279],[332,310],[203,284],[163,306],[171,190],[165,116],[172,53],[124,313],[79,350],[55,344]];
const follow=kick.map(p=>p.slice());follow[9]=[178,253];follow[10]=[228,177];follow[11]=[268,155];
const bones=[[3,4],[4,2],[2,1],[1,0],[1,5],[5,6],[1,7],[7,8],[0,9],[9,10],[10,11],[0,12],[12,13],[13,14]];
function poseAt(t){
 let a=standing,b=standing,f=0;
 if(t<1.9){a=b=standing;}
 else if(t<2.65){a=standing;b=windup;f=smooth((t-1.9)/.75);}
 else if(t<3.45){a=windup;b=airborne;f=smooth((t-2.65)/.8);}
 else if(t<4.05){a=airborne;b=kick;f=smooth((t-3.45)/.6);}
 else if(t<4.6){a=kick;b=follow;f=smooth((t-4.05)/.55);}
 else if(t<6.6){a=b=follow;}
 const result=a.map((p,i)=>[mix(p[0],b[i][0],f),mix(p[1],b[i][1],f)]);
 if(t<1.9||t>=6.6){const breath=Math.sin(t*2.8)*1.6;for(const i of [1,2,3,4,5,7])result[i][1]+=breath;}
 return result;
}
function bindPoint(x,y,brightness,seed){
 let best;
 for(let i=0;i<bones.length;i++){
  const [ai,bi]=bones[i],a=kick[ai],b=kick[bi],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  const u=((x-a[0])*dx+(y-a[1])*dy)/(length*length),cu=clamp(u);
  const distance=Math.hypot(x-a[0]-cu*dx,y-a[1]-cu*dy);
  if(!best||distance<best.distance)best={bone:i,u,v:((x-a[0])*-dy+(y-a[1])*dx)/length,length,distance};
 }
 return{...best,brightness,seed,speed:40+hash(seed+7)*100,vx:(hash(seed+11)-.5)*2,vy:hash(seed+19)*1.6+.3};
}
function bindStandingPoint(point){
 const [x,y,brightness]=point;let best;
 for(let i=0;i<bones.length;i++){
  const [ai,bi]=bones[i],a=standing[ai],b=standing[bi],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  const u=((x-a[0])*dx+(y-a[1])*dy)/(length*length),cu=clamp(u);
  const distance=Math.hypot(x-a[0]-cu*dx,y-a[1]-cu*dy);
  if(!best||distance<best.distance)best={bone:i,u,v:((x-a[0])*-dy+(y-a[1])*dx)/length,length,distance,brightness:.2+.5*brightness};
 }
 return best;
}
function ballAt(t){
 if(t<1.5||t>4.95)return null;
 if(t<4.02){const q=clamp((t-1.5)/2.52);return{x:mix(464,168,q),y:mix(197,26,q)-Math.sin(q*Math.PI)*66};}
 const q=clamp((t-4.02)/.93);return{x:mix(168,-130,q),y:mix(26,-77,q)-Math.sin(q*Math.PI)*44};
}
export async function mountWelcomeParticles(canvas,reference,signal){
 await reference.decode();if(signal.aborted)return;
 const standingData=await fetch(new URL('./assets/login-standing-points.json',import.meta.url),{signal}).then(r=>r.ok?r.json():null).catch(()=>null);
 if(signal.aborted)return;
 const sample=document.createElement('canvas');sample.width=W;sample.height=H;
 const sampleContext=sample.getContext('2d',{willReadFrequently:true});sampleContext.drawImage(reference,0,0,W,H);
 const pixels=sampleContext.getImageData(0,0,W,H).data,points=[];
 for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
  const i=(y*W+x)*4,b=pixels[i+2],g=pixels[i+1],alpha=pixels[i+3];
  if(b>47&&g>24&&alpha>24&&hash(x*37+y)<.83)points.push(bindPoint(x,y,b/255,x*53+y*3));
 }
 // The reference crops one boot outside its frame; keep its particles when the athlete stands.
 for(let i=0;i<95;i++){const q=hash(i+370),x=mix(-28,-55,q),y=mix(274,284,q)+(hash(i+80)-.5)*12;points.push(bindPoint(x,y,.4,i+70000));}
 const radii=[16,7,14,23,9,7,9,7,15,10,8,15,10,8];
 const particleList=points.filter((_,i)=>i%Math.max(1,Math.ceil(points.length/6800))===0);
 const standingGroups=bones.map(()=>[]);
 for(const point of standingData||[]){const bound=bindStandingPoint(point);standingGroups[bound.bone].push(bound);}
 for(const point of particleList){const group=standingGroups[point.bone];if(group.length)point.standing=group[Math.floor(hash(point.seed+193)*group.length)];}
 const ctx=canvas.getContext('2d'),sprite=document.createElement('canvas');sprite.width=sprite.height=24;
 const sc=sprite.getContext('2d'),glow=sc.createRadialGradient(12,12,0,12,12,12);
 glow.addColorStop(0,'rgba(155,215,255,1)');glow.addColorStop(.17,'rgba(61,157,226,.85)');glow.addColorStop(.5,'rgba(0,116,205,.22)');glow.addColorStop(1,'rgba(0,80,170,0)');
 sc.fillStyle=glow;sc.fillRect(0,0,24,24);
 let frame=0,started=performance.now(),pausedAt=null,finished=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const resize=()=>{const dpr=Math.min(devicePixelRatio,1.5);canvas.width=Math.round(canvas.clientWidth*dpr);canvas.height=Math.round(canvas.clientHeight*dpr);};
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 const draw=time=>{
  if(finished||signal.aborted)return;
  const seconds=(time-started)/1000,t=((seconds%DURATION)+DURATION)%DURATION;
  if(reduced.matches){reference.style.opacity='1';canvas.dataset.phase='reduced-motion';ctx.clearRect(0,0,canvas.width,canvas.height);return;}
  const pose=poseAt(t),disperse=t>=4.6&&t<6.6?smooth((t-4.6)/2):t>=6.6?1-smooth((t-6.6)/2.2):0;
  const opacity=t>=4.6&&t<6.6?Math.pow(1-disperse,1.25):t>=6.6?smooth((t-6.6)/1.8):1;
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);ctx.clearRect(0,0,W,H);
  ctx.globalCompositeOperation='lighter';
  for(const p of particleList){
   const [ai,bi]=bones[p.bone],a=pose[ai],b=pose[bi],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1;
   const keyPose=t>=1.9&&t<6.6?smooth((t-1.9)/2.15):0;
   const local=p.standing||p;
   const u=mix(local.u,p.u,keyPose);
   const widthScale=Math.max(.44,Math.min(1.25,Math.pow(length/mix(local.length,p.length,keyPose),.35)));
   const v=mix(local.v,p.v,keyPose)*widthScale;
   let x=a[0]+u*dx-v*dy/length,y=a[1]+u*dy+v*dx/length;
   x+=p.vx*p.speed*disperse+Math.sin(t*2+p.seed)*disperse*10;y-=p.vy*p.speed*disperse;
   const flicker=.85+.15*Math.sin(seconds*4+p.seed);
   const brightness=mix(local.brightness,p.brightness,keyPose);
   ctx.globalAlpha=Math.min(1,(.3+brightness*.9)*mix(.55,1,keyPose)*opacity*flicker);
   const size=3.4+brightness*3.1;ctx.drawImage(sprite,x-size/2,y-size/2,size,size);
  }
  const latticeOpacity=(t<3.45?1:1-smooth((t-3.45)/.6))*opacity;
  if(!standingData&&latticeOpacity>0)for(let bone=0;bone<bones.length;bone++){
   const [ai,bi]=bones[bone],a=pose[ai],b=pose[bi],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1;
   for(let n=0;n<40;n++){
    const u=hash(n+bone*149),v=(hash(n+bone*149+1)-.5)*radii[bone]*1.8*Math.sin(Math.PI*u);
    const x=a[0]+u*dx-v*dy/length,y=a[1]+u*dy+v*dx/length;
    ctx.globalAlpha=latticeOpacity*(.2+hash(n+bone*63)*.3);ctx.drawImage(sprite,x-2,y-2,4,4);
   }
  }
  const ball=ballAt(t);
  if(ball){
   for(let j=7;j>0;j--){const trail=ballAt(t-j*.03);if(!trail)continue;ctx.globalAlpha=(1-j/8)*.1;ctx.drawImage(sprite,trail.x-16,trail.y-16,32,32);}
   ctx.globalAlpha=.6;ctx.drawImage(sprite,ball.x-18,ball.y-18,36,36);
   for(let i=0;i<70;i++){
    const z=1-2*(i+.5)/70,phi=i*2.399963+t*2.7,r=Math.sqrt(1-z*z);
    const x=ball.x+Math.cos(phi)*r*10,y=ball.y+z*10;
    ctx.globalAlpha=.45+.5*(Math.sin(phi)*r*.5+.5);ctx.drawImage(sprite,x-1.4,y-1.4,2.8,2.8);
   }
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  // At ball contact, the original Figma artwork remains the exact visual key pose.
  const artwork=smooth((t-3.78)/.24)*(1-smooth((t-4.05)/.25))*.72;
  reference.style.opacity=String(artwork);
  canvas.dataset.phase=t<1.5?'standing':t<2.65?'ball-arriving':t<3.45?'take-off':t<4.6?'bicycle-kick':t<6.6?'dissolving':'reforming';
  canvas.dataset.cycle=String(Math.floor(seconds/DURATION));canvas.dataset.particles=String(particleList.length);
  canvas.dataset.ball=ball?`${ball.x.toFixed(1)},${ball.y.toFixed(1)}`:'';
  frame=requestAnimationFrame(draw);
 };
 const visibility=()=>{if(document.hidden){pausedAt=performance.now();cancelAnimationFrame(frame);}else{if(pausedAt!==null)started+=performance.now()-pausedAt;pausedAt=null;frame=requestAnimationFrame(draw);}};
 document.addEventListener('visibilitychange',visibility,{signal});
 reduced.addEventListener('change',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);},{signal});
 signal.addEventListener('abort',()=>{finished=true;cancelAnimationFrame(frame);observer.disconnect();},{once:true});
 frame=requestAnimationFrame(draw);
}
