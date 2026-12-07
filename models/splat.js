import {downloadModelFiles} from './loading.js?v=9';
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

export async function openSplat(canvas,signal,onRender,onProgress) {
  const useGzip=typeof DecompressionStream==='function';
  const files=downloadModelFiles(['player.splat',useGzip?'player.sh.gz':'player.sh'],signal,onProgress).then(async([splats,coefficients])=>{
    signal.throwIfAborted();
    if(useGzip)coefficients=await new Response(new Blob([coefficients]).stream().pipeThrough(new DecompressionStream('gzip'),{signal})).arrayBuffer();
    return [splats,coefficients];
  });
  const [B,[splats,coefficients]]=await Promise.all([loadEngine(),files]);signal.throwIfAborted();
  const engine=new B.Engine(canvas,true,{alpha:true,stencil:true});
  const scene=new B.Scene(engine);scene.useRightHandedSystem=true;scene.clearColor=new B.Color4(0,0,0,0);
  const camera=new B.ArcRotateCamera('orbit',Math.PI/2,Math.PI/2.2,3,new B.Vector3(0,.88,0),scene);
  camera.fov=35*Math.PI/180;camera.attachControl(canvas,true);
  camera.lowerRadiusLimit=.45;camera.upperRadiusLimit=12;camera.upperBetaLimit=Math.PI*.495;
  camera.panningSensibility=1100;camera.wheelDeltaPercentage=.012;camera.pinchDeltaPercentage=.012;
  const pointerInput=camera.inputs.attached.pointers;
  if(pointerInput){pointerInput.multiTouchPanAndZoom=true;pointerInput.multiTouchPanning=true;pointerInput.pinchZoom=true;}
  const mesh=new B.GaussianSplattingMesh('Player scan',null,scene);mesh.rotation.set(Math.PI,Math.PI,0);
  // Convert the legacy left-handed splat presentation into the same world as the FBX stage.
  mesh.scaling.x=-1;
  let homeDistance=3,observer,overlay,depthMesh,flight=0,dimensions;
  const lose=canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
  const stopFlight=()=>{cancelAnimationFrame(flight);flight=0;};
  canvas.addEventListener('pointerdown',stopFlight,{signal});
  canvas.addEventListener('wheel',stopFlight,{signal,passive:true});
  signal.addEventListener('abort',()=>{
    stopFlight();overlay?.dispose();engine.stopRenderLoop();observer?.disconnect();camera.detachControl();
    scene.dispose();engine.dispose();lose?.loseContext();
  },{once:true});
  const count=splats.byteLength/32,block=count*16,width=engine.getCaps().maxTextureSize;
  const padded=width*Math.ceil(count/width)*16,sh=[];
  for(let offset=0;offset<coefficients.byteLength;offset+=block){
    const texture=new Uint8Array(padded);texture.set(new Uint8Array(coefficients,offset,block));sh.push(texture);
  }
  mesh.updateData(splats,sh);signal.throwIfAborted();
  // Wait for the Gaussian worker as well as shader compilation before measuring or revealing it.
  await new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});
    scene.executeWhenReady(()=>{signal.removeEventListener('abort',abort);resolve();});
  });signal.throwIfAborted();
  mesh.computeWorldMatrix(true);
  const bounds=mesh.getBoundingInfo().boundingBox;
  const low=bounds.minimumWorld.clone(),high=bounds.maximumWorld.clone();
  dimensions={height:high.y-low.y,width:high.x-low.x,depth:high.z-low.z};
  mesh.position.addInPlace(new B.Vector3(-(low.x+high.x)/2,-low.y,-(low.z+high.z)/2));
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
  // Splat files have no unit metadata. Keep their reconstruction scale explicit.
  const scaleSource='Reference scale · 1 unit = 1 m';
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
  const clearInertia=()=>{camera.inertialAlphaOffset=camera.inertialBetaOffset=camera.inertialRadiusOffset=0;camera.inertialPanningX=camera.inertialPanningY=0;};
  const reset=()=>{stopFlight();clearInertia();camera.setTarget(new B.Vector3(0,dimensions.height*.48,0));camera.alpha=Math.PI/2;camera.beta=Math.atan2(homeDistance,dimensions.height*.12);camera.radius=homeDistance;};
  const zoom=value=>{stopFlight();camera.radius=Math.max(.45,Math.min(12,homeDistance/value));camera.inertialRadiusOffset=0;};
  const setScaleView=enabled=>{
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
  const pan=key=>{
    stopFlight();clearInertia();const t=camera.target.clone();
    if(key==='ArrowLeft'||key==='ArrowRight')t.x+=key==='ArrowLeft'?.04:-.04;
    else t.y+=key==='ArrowUp'?-.04:.04;camera.setTarget(t);
  };
  const resize=()=>{
    if(!canvas.clientWidth||!canvas.clientHeight)return;
    const oldZoom=homeDistance/camera.radius;
    engine.setHardwareScalingLevel(1/Math.min(devicePixelRatio,1.5));engine.resize();
    homeDistance=.5*Math.max(dimensions.height*1.24,dimensions.width*1.38*canvas.clientHeight/canvas.clientWidth)/Math.tan(camera.fov/2)+dimensions.depth*.5;
    camera.radius=Math.max(.45,Math.min(12,homeDistance/oldZoom));
  };
  resize();reset();observer=new ResizeObserver(resize);observer.observe(canvas);
  const draw=()=>{scene.render();onRender(homeDistance/camera.radius);
    canvas.dataset.target=camera.target.asArray().map(n=>n.toFixed(4)).join(',');
    canvas.dataset.camera=camera.position.asArray().map(n=>n.toFixed(4)).join(',');
  };
  engine.runRenderLoop(draw);draw();
  return {
    reset,zoom,pan,setScaleView,dimensions,scaleSource,file:'player.splat',vertices:count,faces:0,fov:35,
    updateMeasurement(next) {
      scene.updateTransformMatrix();
      overlay.update(next);
    }
  };
}
