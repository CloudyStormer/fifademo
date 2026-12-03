import {downloadModelFiles} from './loading.js?v=9';

let library;
function loadEngine() {
  if (!library) library = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./babylon.js', import.meta.url);
    script.onload = () => resolve(window.BABYLON);
    script.onerror = () => { library = null; script.remove(); reject(Error('Gaussian renderer unavailable')); };
    document.head.append(script);
  });
  return library;
}
export async function openSplat(canvas, signal, onRender, onProgress) {
  const useGzip = typeof DecompressionStream === 'function';
  const coefficientFile = useGzip ? 'player.sh.gz' : 'player.sh';
  const files = downloadModelFiles(['player.splat', coefficientFile], signal, onProgress).then(async ([splats, coefficients]) => {
    signal.throwIfAborted();
    if (useGzip) {
      const stream = new Blob([coefficients]).stream().pipeThrough(new DecompressionStream('gzip'), {signal});
      coefficients = await new Response(stream).arrayBuffer();
    }
    return [splats, coefficients];
  });
  const [B, [splats, coefficients]] = await Promise.all([loadEngine(), files]);
  signal.throwIfAborted();
  const engine = new B.Engine(canvas, true, {alpha:true, stencil:true});
  const scene = new B.Scene(engine);
  const camera = new B.ArcRotateCamera('orbit', Math.PI/2, Math.PI/2, 3, new B.Vector3(-.05,.89,.05), scene);
  scene.clearColor = new B.Color4(0,0,0,0);
  camera.fov = 35 * Math.PI / 180;
  camera.attachControl(canvas, true);
  camera.lowerRadiusLimit = .45;
  camera.upperRadiusLimit = 12;
  camera.panningSensibility = 0;
  camera.wheelDeltaPercentage = .012;
  camera.pinchDeltaPercentage = .012;
  const mesh = new B.GaussianSplattingMesh('Player scan', null, scene);
  mesh.rotation.set(Math.PI, Math.PI, 0);
  let homeDistance = 3, observer;
  const lose = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
  signal.addEventListener('abort', () => {
    engine.stopRenderLoop(); observer?.disconnect(); camera.detachControl();
    scene.dispose(); engine.dispose(); lose?.loseContext();
  }, {once:true});
  const count = splats.byteLength / 32;
  const block = count * 16;
  const width = engine.getCaps().maxTextureSize;
  const padded = width * Math.ceil(count / width) * 16;
  const sh = [];
  for (let offset = 0; offset < coefficients.byteLength; offset += block) {
    const texture = new Uint8Array(padded);
    texture.set(new Uint8Array(coefficients, offset, block));
    sh.push(texture);
  }
  mesh.updateData(splats, sh);
  signal.throwIfAborted();
  const reset = () => {
    camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
    camera.alpha = Math.PI / 2; camera.beta = Math.PI / 2; camera.radius = homeDistance;
  };
  const zoom = value => { camera.radius = Math.max(.45, Math.min(12, homeDistance / value)); camera.inertialRadiusOffset = 0; };
  const resize = () => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const oldZoom = homeDistance / camera.radius;
    engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio, 1.5));
    engine.resize();
    homeDistance = Math.max(1.8, 1.06 * canvas.clientHeight / canvas.clientWidth) * .54 / Math.tan(camera.fov / 2) + .15;
    zoom(oldZoom);
  };
  resize(); reset();
  observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const draw = () => { scene.render(); onRender(homeDistance / camera.radius); };
  engine.runRenderLoop(draw);
  await new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, {once:true});
    scene.executeWhenReady(() => { signal.removeEventListener('abort', abort); resolve(); });
  });
  signal.throwIfAborted();
  draw();
  return {reset, zoom, file:'player.splat', vertices:count, faces:0, fov:camera.fov * 180 / Math.PI};
}
