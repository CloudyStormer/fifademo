import {
  WebGLRenderer, PerspectiveCamera, Scene, HemisphereLight, DirectionalLight,
  LoadingManager, FBXLoader, OrbitControls, Box3, Vector3, Group, MeshPhongMaterial, MeshBasicMaterial,
  PlaneGeometry, Mesh, Texture, Line, LineBasicMaterial, BufferGeometry, Float32BufferAttribute, PCFSoftShadowMap, DoubleSide, ShaderMaterial
} from './three-fbx.js?v=33-depth';
import {inspectionCamera, gridSegments, worldFloorCanvas, contactShadowCanvas, createWorldOverlay} from './world.js?v=33-depth';
import {annotationVertexShader, annotationFragmentShader} from './annotations.js?v=33-depth';
import {downloadModelFiles, throwIfAborted} from './loading.js?v=37-mobile-fixes';

let webpSupport;
function supportsLosslessWebP() {
  if (!webpSupport) {
    webpSupport = new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(true);
      image.onerror = () => resolve(false);
      // A 1×1 lossless WebP. Older browsers keep the original PNG files.
      image.src = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA4AAAAvAAAAAAcQEf0PRET/Aw==';
    });
  }
  return webpSupport;
}

function createTriangleMaterial() {
  const material = new MeshPhongMaterial({color:0x172028, specular:0x0c0c0c, shininess:14});
  material.onBeforeCompile = shader => {
    // FBXLoader emits three consecutive, unindexed vertices for each triangle.
    shader.vertexShader = ('varying vec3 vTriangleCorner;\n' + shader.vertexShader).replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n' +
      'int corner = gl_VertexID % 3;\n' +
      'vTriangleCorner = vec3(equal(ivec3(corner), ivec3(0, 1, 2)));'
    );
    shader.fragmentShader = ('varying vec3 vTriangleCorner;\n' + shader.fragmentShader).replace(
      '#include <opaque_fragment>',
      // Cap the width within each face so fine meshes don't become a solid color.
      'vec3 width = clamp(fwidth(vTriangleCorner), vec3(0.0001), vec3(0.19));\n' +
      'vec3 interior = smoothstep(vec3(0.0), width, vTriangleCorner);\n' +
      'float edge = 1.0 - min(interior.x, min(interior.y, interior.z));\n' +
      'outgoingLight = mix(outgoingLight, vec3(0.48, 0.65, 0.82), edge);\n' +
      '#include <opaque_fragment>'
    );
  };
  return material;
}

function attachDepthAnnotations(scene, batch) {
  const atlas = new Texture(batch.atlas);
  atlas.needsUpdate = true;
  const geometry = new BufferGeometry();
  const attributes = [
    ['position', batch.positions, 3], ['annotationColor', batch.colors, 4], ['annotationUV', batch.uvs, 2]
  ].map(([name, data, size]) => {
    const attribute = new Float32BufferAttribute(data, size);
    geometry.setAttribute(name, attribute);
    return { data, attribute };
  });
  geometry.setDrawRange(0, 0);
  const material = new ShaderMaterial({
    vertexShader: annotationVertexShader,
    fragmentShader: annotationFragmentShader,
    uniforms: {annotationAtlas:{value:atlas},annotationTop:{value:1}},
    side: DoubleSide, transparent: true, depthTest: true, depthWrite: false
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 10;
  scene.add(mesh);
  return {
    update(count, clipTop) {
      for (const { data, attribute } of attributes) {
        attribute.array.set(data);
        attribute.needsUpdate = true;
      }
      material.uniforms.annotationTop.value = clipTop;
      geometry.setDrawRange(0, count);
    },
    setVisible(value) {
      mesh.visible = value;
      if (!value) geometry.setDrawRange(0, 0);
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      atlas.dispose();
    }
  };
}

export async function openMesh(canvas, mode, signal, onRender, {appearance, onProgress, presentation, getFraming}) {
  const poster = presentation === 'poster';
  const file = mode + '.fbx';
  const textures = mode === 'scan' ? ['Scanned_mesh'] : [
    'Body_Colour','Body_Normal','Body_Spec','Boots_Colour','Boots_Normal','Boots_Spec',
    'Hair_Colour','Hair_Normal','Hair_Spec','Head_Colour','Head_Normal','Head_Spec','sm_FootballKit_Colour'
  ];
  const textureNames = textures.map(suffix => '627233654_' + suffix + '.png');
  const useWebP = mode === 'avatar' && await supportsLosslessWebP();
  const textureFiles = textureNames.map(name => useWebP && name.endsWith('_Normal.png') ? name.replace('.png', '.webp') : name);
  throwIfAborted(signal);
  const [buffer, ...textureBytes] = await downloadModelFiles([file, ...textureFiles], signal, onProgress);
  throwIfAborted(signal);
  const renderer = new WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, poster ? 2 : 1.5));
  renderer.shadowMap.enabled = !poster;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, .02, 40);
  const controls = new OrbitControls(camera, canvas);
  controls.screenSpacePanning = true;
  controls.maxPolarAngle = Math.PI * .495;
  controls.minDistance = .45;
  controls.maxDistance = 12;
  if (poster) {
    controls.minPolarAngle = Math.PI * .36;
  }
  const manager = new LoadingManager();
  const textureURLs = [];
  let model, observer, overlay, homeDistance = 3, flight = 0;
  let dimensions, scaleSource;
  const originals = new Map();
  const worldResources = [];
  const appearances = {
    default: null,
    white: new MeshPhongMaterial({color:0xf4f4f4, specular:0x181818, shininess:18}),
    wireframe: createTriangleMaterial()
  };

  const direction = new Vector3();
  const draw = () => {
    if (signal.aborted) return;
    if (overlay) {
      camera.updateMatrixWorld();
      overlay.update();
    }
    renderer.render(scene, camera);
    onRender?.(homeDistance / controls.getDistance());
    canvas.dataset.target = controls.target.toArray().map(n=>n.toFixed(4)).join(',');
    canvas.dataset.camera = camera.position.toArray().map(n=>n.toFixed(4)).join(',');
  };
  const setAppearance = value => {
    const material = appearances[value];
    for (const [node, original] of originals) node.material = material || original;
    draw();
  };
  const zoom = value => {
    const radius = Math.min(controls.maxDistance, Math.max(controls.minDistance, homeDistance / value));
    direction.copy(camera.position).sub(controls.target).setLength(radius);
    camera.position.copy(controls.target).add(direction);
    controls.update();
  };
  const stopFlight = () => { cancelAnimationFrame(flight); flight = 0; };
  const rotate = angle => {
    direction.copy(camera.position).sub(controls.target).applyAxisAngle(camera.up, angle);
    camera.position.copy(controls.target).add(direction);
    controls.update();
  };
  const defaultTarget = () => new Vector3(0, dimensions.height * .48, 0);
  const reset = () => {
    stopFlight();
    controls.target.copy(defaultTarget());
    camera.position.set(poster ? homeDistance * .19 : 0, controls.target.y + dimensions.height * .12, homeDistance);
    controls.update(); draw();
  };
  const setScaleView = enabled => {
    if (!overlay) return;
    stopFlight(); overlay.setVisible(enabled);
    const start = camera.position.clone(), startTarget = controls.target.clone();
    const target = enabled ? new Vector3(inspectionCamera.targetX, dimensions.height * inspectionCamera.targetHeight, 0) : defaultTarget();
    const end = enabled ? new Vector3(...inspectionCamera.direction).normalize().multiplyScalar(homeDistance * inspectionCamera.distance).add(target)
      : new Vector3(0,target.y + dimensions.height * .12,homeDistance);
    const began = performance.now();
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1100;
    const tick = now => {
      if(signal.aborted)return;
      const t=duration ? Math.min(1,(now-began)/duration) : 1;
      const ease=t*t*(3-2*t);
      camera.position.lerpVectors(start,end,ease);controls.target.lerpVectors(startTarget,target,ease);
      controls.update();draw();
      if(t<1)flight=requestAnimationFrame(tick);else flight=0;
    };
    flight=requestAnimationFrame(tick);
  };
  const pan = key => {
    stopFlight();
    const right = new Vector3().setFromMatrixColumn(camera.matrix,0).multiplyScalar((key==='ArrowLeft'?1:-1)*.04);
    if(key==='ArrowUp'||key==='ArrowDown')right.set(0,key==='ArrowUp'?-.04:.04,0);
    camera.position.add(right);controls.target.add(right);controls.update();draw();
  };
  controls.addEventListener('start',stopFlight);
  signal.addEventListener('abort', () => {
    observer?.disconnect(); stopFlight(); overlay?.dispose();
    worldResources.forEach(resource=>resource.dispose());
    controls.removeEventListener('change', draw);
    controls.dispose();
    appearances.white.dispose();
    appearances.wireframe.dispose();
    model?.traverse(node => {
      node.geometry?.dispose();
      for (const m of [].concat(originals.get(node) || node.material || [])) {
        for (const t of Object.values(m)) if (t?.isTexture) t.dispose();
        m.dispose();
      }
      node.skeleton?.dispose();
    });
    scene.clear();
    renderer.dispose();
    renderer.forceContextLoss();
  }, {once:true});

  const hemisphere = new HemisphereLight();
  scene.add(hemisphere);
  const [keyLight] = [
    [0xfff3e5, 1.65, -2, 3, 4], [0xdceaff, .53, 3, 1, 2], [0xe2edff, .72, 2, 2, -3]
  ].map(([color, strength, x, y, z]) => {
    const light = new DirectionalLight(color, strength);
    light.position.set(x, y, z);
    scene.add(light);
    return light;
  });
  // Replace some direct key light with cooler sky light and warm floor bounce.
  function applyLighting(enabled) {
    hemisphere.color.setHex(enabled ? 0xe8f3ff : 0xfff8f2);
    hemisphere.groundColor.setHex(enabled ? 0xf8dcbf : 0xc0b4ac);
    hemisphere.intensity = enabled ? 1.95 : 1.35;
    keyLight.intensity = enabled ? 1.20 : 1.65;
  }
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024,1024);
  keyLight.shadow.camera.left=-2;keyLight.shadow.camera.right=2;
  keyLight.shadow.camera.top=3;keyLight.shadow.camera.bottom=-1;
  keyLight.shadow.normalBias=.015;keyLight.shadow.bias=-.00015;
  keyLight.shadow.radius=3;
  applyLighting(true);
  if (poster) {
    hemisphere.intensity = 2.15;
    keyLight.color.setHex(0xfff4e8);
    keyLight.intensity = 1.85;
    const rimLight = new DirectionalLight(0x73efff, 2.2);
    rimLight.position.set(2, 1.7, -2.8);
    scene.add(rimLight);
    const edgeLight = new DirectionalLight(0x63aaff, 1.55);
    edgeLight.position.set(-2, .4, -1.6);
    scene.add(edgeLight);
  }

  const images = new Map();
  signal.addEventListener('abort', () => textureURLs.forEach(url => URL.revokeObjectURL(url)), {once:true});
  textureNames.forEach((name, index) => {
    const type = textureFiles[index].endsWith('.webp') ? 'image/webp' : 'image/png';
    const url = URL.createObjectURL(new Blob([textureBytes[index]], {type}));
    textureURLs.push(url);
    images.set(name, url);
  });
  // Resolve after every FBX material image is decoded.
  manager.setURLModifier(path => images.get(path.split(/[\\/]/).pop()) || path);
  await new Promise((resolve, reject) => {
    manager.onLoad = resolve;
    manager.onError = () => reject(Error('Texture decode failed'));
    manager.itemStart('fbx');
    model = new FBXLoader(manager).parse(buffer, '');
    manager.itemEnd('fbx');
  });
  throwIfAborted(signal);
  const bounds = new Box3().setFromObject(model, true);
  const extent = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const sourceUnit = Number(model.userData.unitScaleFactor);
  const hasPhysicalUnits = Number.isFinite(sourceUnit) && sourceUnit > 0;
  // FBX UnitScaleFactor is relative to centimetres; the inspection world uses metres.
  const scale = hasPhysicalUnits ? sourceUnit / 100 : 1.8 / extent.y;
  dimensions = {height:extent.y*scale,width:extent.x*scale,depth:extent.z*scale};
  scaleSource = hasPhysicalUnits ? 'Source model units · metres' : 'Reference scale · height set to 1.80 m';
  const group = new Group();
  group.scale.setScalar(scale);
  group.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
  group.add(model);
  scene.add(group);
  group.updateMatrixWorld(true);
  // FBX exports a broad grey Phong highlight even for diffuse skin and cloth.
  // Use the scanned albedo for color and keep specular detail localized.
  const materials = new Set();
  const crown = new Vector3(0, -Infinity, 0);
  const vertex = new Vector3();
  let vertices = 0, faces = 0;
  model.traverse(node => {
    if (!node.isMesh) return;
    originals.set(node,node.material);node.castShadow=true;node.receiveShadow=true;
    for (const material of [].concat(node.material || [])) materials.add(material);
    const positions = node.geometry.getAttribute('position').count;
    if (!poster) {
      for (let i = 0; i < positions; i++) {
        node.getVertexPosition(i, vertex).applyMatrix4(node.matrixWorld);
        if (vertex.y > crown.y) crown.copy(vertex);
      }
    }
    vertices += positions;
    faces += (node.geometry.index?.count ?? positions) / 3;
  });
  for (const material of materials) {
    if (!material.map) continue;
    material.color.setRGB(1, 1, 1);
    material.specular?.setRGB(.035,.035,.035);
    material.shininess = material.specularMap ? 28 : 18;
  }
  if (!poster) {
    const groundGeometry = new PlaneGeometry(24,24);
    const floorTexture=new Texture(worldFloorCanvas());floorTexture.needsUpdate=true;
    const groundMaterial = new MeshPhongMaterial({color:0x172534,map:floorTexture,transparent:true,depthWrite:false,specular:0x111b23,shininess:6,side:DoubleSide});
    const ground = new Mesh(groundGeometry,groundMaterial);
    ground.rotation.x=-Math.PI/2;ground.position.y=-.008;ground.receiveShadow=true;scene.add(ground);
    worldResources.push(groundGeometry,groundMaterial,floorTexture);
    const positions=[],colors=[];
    for(const {a,b,major,alphaA,alphaB} of gridSegments()) {
      positions.push(...a,...b);
      const rgb=major?[.47,.58,.67]:[.34,.46,.54];
      colors.push(...rgb,alphaA,...rgb,alphaB);
    }
    const gridGeometry=new BufferGeometry();gridGeometry.setAttribute('position',new Float32BufferAttribute(positions,3));
    gridGeometry.setAttribute('color',new Float32BufferAttribute(colors,4));
    const gridMaterial=new LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
    const grid=new Line(gridGeometry,gridMaterial);grid.isLineSegments=true;grid.position.y=.002;scene.add(grid);
    worldResources.push(gridGeometry,gridMaterial);
    const shadowTexture=new Texture(contactShadowCanvas());shadowTexture.needsUpdate=true;
    const shadowGeometry=new PlaneGeometry(Math.max(.9,dimensions.width*1.35),Math.max(.7,dimensions.depth*2.6));
    const shadowMaterial=new MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false});
    const shadow=new Mesh(shadowGeometry,shadowMaterial);shadow.rotation.x=-Math.PI/2;shadow.position.y=.004;scene.add(shadow);
    worldResources.push(shadowTexture,shadowGeometry,shadowMaterial);
    const project=point=>{
      const p=new Vector3(...point).project(camera);
      return {x:(p.x+1)*canvas.clientWidth/2,y:(1-p.y)*canvas.clientHeight/2,z:p.z};
    };
    overlay=createWorldOverlay(canvas, dimensions, project, [crown.x, crown.z], batch=>attachDepthAnnotations(scene,batch));
  }
  setAppearance(appearance);
  const resize = () => {
    const {clientWidth:w, clientHeight:h} = canvas;
    if (!w || !h) return;
    const oldZoom = homeDistance / (controls.getDistance() || homeDistance);
    const frame = getFraming?.();
    if (frame) {
      // Fit the default view inside its original space, then expose the entire poster as the viewport.
      camera.setViewOffset(frame.width, frame.height, -frame.x, -frame.y, w, h);
      controls.panSpeed = h / frame.height;
    } else {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    renderer.setSize(w, h, false);
    const heightPadding = poster ? 1.03 : 1.24;
    const widthPadding = poster ? 1.14 : 1.38;
    homeDistance = .5 * Math.max(dimensions.height*heightPadding, dimensions.width*widthPadding / camera.aspect) / Math.tan(camera.fov * Math.PI / 360) + dimensions.depth * .5;
    zoom(oldZoom);
    draw();
  };
  camera.position.z = homeDistance;
  controls.addEventListener('change', draw);
  resize(); reset();
  observer = new ResizeObserver(resize);
  observer.observe(canvas);
  return {
    reset, zoom, rotate, pan, setAppearance, setScaleView,
    updateMeasurement(next) {
      if (!signal.aborted && overlay?.update(next)) renderer.render(scene,camera);
    },
    dimensions, scaleSource, file, vertices, faces:Math.round(faces), fov:camera.fov
  };
}
