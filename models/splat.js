import {downloadModelFiles, throwIfAborted} from './loading.js?v=37-mobile-fixes';
import {inspectionCamera,gridSegments,worldFloorCanvas,contactShadowCanvas,createWorldOverlay} from './world.js?v=33-depth';
import {annotationVertexShader,annotationFragmentShader} from './annotations.js?v=33-depth';
let library;
function loadEngine() {
  if(!library)library=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=new URL('./babylon.js',import.meta.url);
    script.onload=()=>resolve(window.BABYLON);
    script.onerror=()=>{library=null;script.remove();reject(Error('Gaussian renderer unavailable'));};
    document.head.append(script);
  });return library;
}

function attachDepthAnnotations(B, scene, batch, depthIsReady) {
  const overlay = new B.Mesh('Dimension axes and rulings', scene);
  const attributes = [
    ['position', batch.positions, 3], ['annotationColor', batch.colors, 4], ['annotationUV', batch.uvs, 2]
  ];
  for (const [name,data,size] of attributes) overlay.setVerticesData(name,data,true,size);
  const indices = Uint16Array.from({length:batch.positions.length/3}, (_,index) => index);
  overlay.setIndices(indices);

  const atlas = new B.DynamicTexture('Dimension labels', batch.atlas, scene, false);
  atlas.update(true);
  const material = new B.ShaderMaterial('Dimension ink', scene, {
    vertexSource: 'attribute vec3 position;\n' + annotationVertexShader,
    fragmentSource: annotationFragmentShader
  }, {
    attributes: attributes.map(([name])=>name),
    uniforms: ['annotationTop'], samplers: ['annotationAtlas'], needAlphaBlending: true
  });
  material.setTexture('annotationAtlas',atlas);
  material.backFaceCulling = false;
  material.depthFunction = B.Constants.LEQUAL;
  material.disableDepthWrite = true;
  overlay.material = material;
  overlay.alwaysSelectAsActiveMesh = true;
  overlay.isPickable = false;
  overlay.isVisible = false;
  overlay.renderingGroupId = 2;
  overlay.setEnabled(false);
  scene.setRenderingAutoClearDepthStencil(1,false);
  scene.setRenderingAutoClearDepthStencil(2,false);
  return {
    update(count, clipTop) {
      overlay.isVisible = count > 0 && depthIsReady();
      if (!overlay.isVisible) return;
      // Keep the global submesh intact and collapse the unpainted triangles.
      batch.positions.fill(0,count*3);
      for (const [name,data] of attributes) overlay.updateVerticesData(name,data);
      material.setFloat('annotationTop',clipTop);
    },
    setVisible(value) {
      overlay.setEnabled(value);
      overlay.isVisible = false;
    },
    dispose() {
      overlay.dispose();
      material.dispose();
      atlas.dispose();
    }
  };
}

function attachTouchGesture(canvas, camera, signal) {
  const fingers = new Map();
  let previous, frame = 0;
  const readPair = () => {
    if (fingers.size !== 2) return;
    const [first, second] = fingers.values();
    return {
      x: (first.clientX + second.clientX) / 2,
      y: (first.clientY + second.clientY) / 2,
      distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
    };
  };
  const reset = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = readPair();
  };
  const apply = () => {
    frame = 0;
    const next = readPair();
    if (!previous || !next) return;

    // Compare the pair once per frame. Its centre pans and its spacing zooms.
    const dx = next.x - previous.x, dy = next.y - previous.y;
    if (Math.hypot(dx, dy) >= 1) {
      camera.inertialPanningX -= dx / camera.panningSensibility;
      camera.inertialPanningY += dy / camera.panningSensibility;
      previous.x = next.x;
      previous.y = next.y;
    }
    if (previous.distance <= 1 || next.distance <= 1) {
      previous.distance = next.distance;
    } else if (Math.abs(next.distance - previous.distance) >= 2) {
      const radius = camera.radius * previous.distance / next.distance;
      camera.inertialRadiusOffset = 0;
      camera.radius = Math.max(camera.lowerRadiusLimit, Math.min(camera.upperRadiusLimit, radius));
      previous.distance = next.distance;
    }
  };
  const events = {capture:true, signal};
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    fingers.set(event.pointerId, event);
    reset();
  }, events);
  canvas.addEventListener('pointermove', event => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, event);
    if (fingers.size === 2 && !frame) frame = requestAnimationFrame(apply);
  }, events);
  const release = event => {
    if (!fingers.has(event.pointerId)) return;
    if (event.type === 'pointerup' && frame) {
      cancelAnimationFrame(frame);
      apply();
    }
    fingers.delete(event.pointerId);
    reset();
  };
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(name, release, events);
  }
  signal.addEventListener('abort', () => {
    fingers.clear();
    reset();
  }, {once:true});
}

export async function openSplat(canvas,signal,onRender,onProgress,{presentation,getFraming} = {}) {
  const poster = presentation === 'poster';
  const [B,[splats]]=await Promise.all([loadEngine(),downloadModelFiles(['player.splat'],signal,onProgress)]);
  throwIfAborted(signal);
  const engine=new B.Engine(canvas,true,{alpha:true,stencil:true});
  const scene=new B.Scene(engine);scene.useRightHandedSystem=true;scene.clearColor=new B.Color4(0,0,0,0);
  const camera=new B.ArcRotateCamera('orbit',Math.PI/2,Math.PI/2.2,3,new B.Vector3(0,.88,0),scene);
  const baseFov = 35*Math.PI/180;
  camera.fov=baseFov;
  canvas.style.touchAction = 'none';
  camera.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
  camera.panningSensibility = 1100;
  const pointers = camera.inputs.attached.pointers;
  pointers.buttons = [0, 2];
  pointers.multiTouchPanAndZoom = false;
  pointers.multiTouchPanning = false;
  pointers.pinchZoom = false;
  if (poster) {
    camera.minZ = .02;
    camera.maxZ = 40;
    camera.lowerBetaLimit = Math.PI * .36;
  }
  camera.attachControl(canvas,true);
  camera.lowerRadiusLimit=.45;camera.upperRadiusLimit=12;camera.upperBetaLimit=Math.PI*.495;
  camera.wheelDeltaPercentage=.012;
  attachTouchGesture(canvas, camera, signal);
  const mesh=new B.GaussianSplattingMesh('Player scan',null,scene);mesh.rotation.set(Math.PI,Math.PI,0);
  // Convert the legacy left-handed splat presentation into the same world as the FBX stage.
  mesh.scaling.x=-1;
  let homeDistance=3,observer,overlay,depthMesh,flight=0,dimensions;
  const lose=canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
  const stopFlight=()=>{cancelAnimationFrame(flight);flight=0;};
  canvas.addEventListener('pointerdown',event=>{if (event.button === 0 || event.button === 2) stopFlight();},{signal});
  canvas.addEventListener('wheel',stopFlight,{signal,passive:true});
  signal.addEventListener('abort',()=>{
    stopFlight();overlay?.dispose();engine.stopRenderLoop();observer?.disconnect();camera.detachControl();
    scene.dispose();engine.dispose();lose?.loseContext();
  },{once:true});
  const count=splats.byteLength/32;
  // The captured base colors keep strong directional tints out of the inspection view.
  mesh.updateData(splats);throwIfAborted(signal);
  // Wait for the Gaussian worker as well as shader compilation before measuring or revealing it.
  await new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});
    scene.executeWhenReady(()=>{signal.removeEventListener('abort',abort);resolve();});
  });throwIfAborted(signal);
  mesh.computeWorldMatrix(true);
  const bounds=mesh.getBoundingInfo().boundingBox;
  const low=bounds.minimumWorld.clone(),high=bounds.maximumWorld.clone();
  dimensions={height:high.y-low.y,width:high.x-low.x,depth:high.z-low.z};
  mesh.position.addInPlace(new B.Vector3(-(low.x+high.x)/2,-low.y,-(low.z+high.z)/2));
  // Splat files have no unit metadata. Keep their reconstruction scale explicit.
  const scaleSource='Reference scale · 1 unit = 1 m';
  if (!poster) {
    const worldMatrix = mesh.computeWorldMatrix(true);
    const splatRows = new Float32Array(splats);
    let top = 0;
    for (let i = 8; i < splatRows.length; i += 8) {
      if (splatRows[i + 1] > splatRows[top + 1]) top = i;
    }
    // The renderer flips the packed Y coordinate before applying the mesh transform.
    const crown = B.Vector3.TransformCoordinates(
      new B.Vector3(splatRows[top], -splatRows[top + 1], splatRows[top + 2]), worldMatrix
    );
    const hemisphere=new B.HemisphericLight('sky',new B.Vector3(0,1,0),scene);
    hemisphere.intensity=1.1;hemisphere.groundColor=new B.Color3(.16,.21,.27);
    const ground=B.MeshBuilder.CreateGround('metric floor',{width:24,height:24},scene);
    ground.position.y=-.008;
    const floor=new B.StandardMaterial('floor',scene);floor.diffuseColor=B.Color3.FromHexString('#172534');
    floor.specularColor=B.Color3.Black();
    const floorTexture=new B.DynamicTexture('floor fade',{width:256,height:256},scene,false);
    floorTexture.getContext().drawImage(worldFloorCanvas(),0,0);floorTexture.update();floorTexture.hasAlpha=true;
    floor.diffuseTexture=floorTexture;floor.useAlphaFromDiffuseTexture=true;ground.material=floor;
    const segments=gridSegments();
    const lines=segments.map(({a,b})=>[new B.Vector3(...a),new B.Vector3(...b)]);
    const colors=segments.map(({major,alphaA,alphaB})=>{
      const rgb=major?[.47,.58,.67]:[.34,.46,.54];
      return[new B.Color4(...rgb,alphaA),new B.Color4(...rgb,alphaB)];
    });
    const grid=B.MeshBuilder.CreateLineSystem('0.20 metre grid',{lines,colors,useVertexAlpha:true},scene);grid.position.y=.002;grid.isPickable=false;
    const shadow=B.MeshBuilder.CreateGround('contact shadow',{width:Math.max(.9,dimensions.width*1.35),height:Math.max(.7,dimensions.depth*2.6)},scene);
    shadow.position.y=.004;shadow.isPickable=false;
    const shadowMaterial=new B.StandardMaterial('soft contact',scene);
    const texture=new B.DynamicTexture('contact falloff',{width:256,height:256},scene,false);
    texture.getContext().drawImage(contactShadowCanvas(),0,0);texture.update();texture.hasAlpha=true;
    shadowMaterial.diffuseTexture=texture;shadowMaterial.opacityTexture=texture;shadowMaterial.useAlphaFromDiffuseTexture=true;
    shadowMaterial.disableLighting=true;shadowMaterial.emissiveColor=B.Color3.White();shadowMaterial.backFaceCulling=false;shadow.material=shadowMaterial;
    const project=point=>{
      const p=B.Vector3.TransformCoordinates(new B.Vector3(...point),scene.getTransformMatrix());
      return{x:(p.x+1)*canvas.clientWidth/2,y:(1-p.y)*canvas.clientHeight/2,z:p.z};
    };
    overlay=createWorldOverlay(canvas, dimensions, project, [crown.x, crown.z],
      batch=>attachDepthAnnotations(B,scene,batch,()=>depthMesh?.isReady()));
    scene.onBeforeCameraRenderObservable.add(()=>overlay.update());
    scene.onBeforeRenderingGroupObservable.add(()=>{
      // Preserve the blended scan colors, but build a fresh depth buffer from its splat geometry.
      engine.setDepthWrite(true);
      engine.clear(null,false,true,false);
    }, 1<<1);
  }
  function setDepthVisible(visible) {
    if (visible && !depthMesh) {
      depthMesh=mesh.clone('Measurement occlusion depth');
      depthMesh.isPickable=false;
      depthMesh.renderingGroupId=1;
      const depthMaterial=new B.GaussianSplattingMaterial('Measurement depth only',scene);
      depthMaterial.disableColorWrite=true;
      depthMaterial.forceDepthWrite=true;
      depthMesh.material=depthMaterial;
    }
    depthMesh?.setEnabled(visible);
  }
  const clearInertia=()=>{
    camera.inertialAlphaOffset=camera.inertialBetaOffset=camera.inertialRadiusOffset=0;
    camera.inertialPanningX=camera.inertialPanningY=0;
  };
  const reset=()=>{stopFlight();clearInertia();camera.setTarget(new B.Vector3(0,dimensions.height*.48,0));camera.alpha=poster ? Math.atan2(1,.19) : Math.PI/2;camera.beta=Math.atan2(homeDistance,dimensions.height*.12);camera.radius=homeDistance;};
  const rotate=angle=>{stopFlight();clearInertia();camera.alpha-=angle;};
  const zoom=value=>{stopFlight();camera.radius=Math.max(.45,Math.min(12,homeDistance/value));camera.inertialRadiusOffset=0;};
  const setScaleView=enabled=>{
    if (!overlay) return;
    stopFlight();clearInertia();overlay.setVisible(enabled);
    setDepthVisible(enabled);
    const start={a:camera.alpha,b:camera.beta,r:camera.radius,t:camera.target.clone()};
    const target=new B.Vector3(enabled?inspectionCamera.targetX:0,dimensions.height*(enabled?inspectionCamera.targetHeight:.48),0);
    const [vx,vy,vz]=inspectionCamera.direction;
    const end={a:enabled?Math.atan2(vz,vx):Math.PI/2,b:enabled?Math.acos(vy/Math.hypot(vx,vy,vz)):Math.atan2(homeDistance,dimensions.height*.12),r:homeDistance*(enabled?inspectionCamera.distance:1)};
    const began=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:1100;
    const tick=now=>{
      if(signal.aborted)return;const t=duration?Math.min(1,(now-began)/duration):1,e=t*t*(3-2*t);
      camera.setTarget(B.Vector3.Lerp(start.t,target,e));camera.alpha=start.a+(end.a-start.a)*e;
      camera.beta=start.b+(end.b-start.b)*e;camera.radius=start.r+(end.r-start.r)*e;
      if(t<1)flight=requestAnimationFrame(tick);else flight=0;
    };flight=requestAnimationFrame(tick);
  };
  const resize=()=>{
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if(!w||!h)return;
    const oldZoom=homeDistance/camera.radius;
    engine.setHardwareScalingLevel(1/Math.min(devicePixelRatio,poster ? 2 : 1.5));engine.resize();
    const frame=getFraming?.();
    const aspect=frame ? frame.width/frame.height : w/h;
    homeDistance=.5*Math.max(dimensions.height*(poster ? 1.03 : 1.24),dimensions.width*(poster ? 1.14 : 1.38)/aspect)/Math.tan(baseFov/2)+dimensions.depth*.5;
    if (frame) {
      // Expand the frustum from the portrait slot to the full artwork without cropping a zoomed player.
      camera.unfreezeProjectionMatrix();
      camera.fov=2*Math.atan(Math.tan(baseFov/2)*h/frame.height);
      const shift=B.Matrix.Translation((2*frame.x+frame.width)/w-1, 1-(2*frame.y+frame.height)/h, 0);
      camera.freezeProjectionMatrix(camera.getProjectionMatrix(true).multiply(shift));
    }
    camera.radius=Math.max(.45,Math.min(12,homeDistance/oldZoom));
  };
  resize();reset();observer=new ResizeObserver(resize);observer.observe(canvas);
  const draw=()=>{scene.render();onRender(homeDistance/camera.radius);
    canvas.dataset.target=camera.target.asArray().map(n=>n.toFixed(4)).join(',');
    canvas.dataset.camera=camera.position.asArray().map(n=>n.toFixed(4)).join(',');
  };
  engine.runRenderLoop(draw);draw();
  return {
    reset,zoom,rotate,setScaleView,dimensions,scaleSource,file:'player.splat',vertices:count,faces:0,fov:35,
    updateMeasurement(next) {
      scene.updateTransformMatrix();
      overlay?.update(next);
    }
  };
}
