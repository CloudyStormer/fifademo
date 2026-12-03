import {
  WebGLRenderer, PerspectiveCamera, Scene, HemisphereLight, DirectionalLight,
  LoadingManager, FBXLoader, OrbitControls, Box3, Vector3, Group, MeshPhongMaterial
} from './three-fbx.js?v=3';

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

export async function openMesh(canvas, mode, signal, onZoom, {appearance = 'default', environmentLight = false} = {}) {
  const file = mode + '.fbx';
  const response = await fetch(new URL(file, import.meta.url), {signal});
  if (!response.ok) throw Error('Could not load ' + file);
  const buffer = await response.arrayBuffer();
  signal.throwIfAborted();
  const renderer = new WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, .02, 40);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = .45;
  controls.maxDistance = 12;
  const manager = new LoadingManager();
  const textureURLs = [];
  let model, observer, homeDistance = 3;
  const appearances = {
    default: null,
    white: new MeshPhongMaterial({color:0xf4f4f4, specular:0x181818, shininess:18}),
    wireframe: createTriangleMaterial()
  };
  scene.overrideMaterial = appearances[appearance];
  const direction = new Vector3();
  const draw = () => {
    if (signal.aborted) return;
    renderer.render(scene, camera);
    onZoom(homeDistance / controls.getDistance());
  };
  const setAppearance = value => {
    const material = appearances[value];
    if (scene.overrideMaterial === material) return;
    scene.overrideMaterial = material;
    draw();
  };
  const zoom = value => {
    const radius = Math.min(controls.maxDistance, Math.max(controls.minDistance, homeDistance / value));
    direction.copy(camera.position).sub(controls.target).setLength(radius);
    camera.position.copy(controls.target).add(direction);
    controls.update();
  };
  const reset = () => {
    controls.target.set(0, 0, 0);
    camera.position.set(0, 0, homeDistance);
    controls.update();
    draw();
  };
  signal.addEventListener('abort', () => {
    observer?.disconnect();
    controls.removeEventListener('change', draw);
    controls.dispose();
    appearances.white.dispose();
    appearances.wireframe.dispose();
    model?.traverse(node => {
      node.geometry?.dispose();
      for (const m of [].concat(node.material || [])) {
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
  applyLighting(environmentLight);
  const setEnvironmentLight = enabled => {
    applyLighting(enabled);
    draw();
  };

  // Resolve after every FBX material image is decoded. Preload through the active
  // AbortSignal so switching representations also cancels outstanding downloads.
  const textures = mode === 'scan' ? ['Scanned_mesh'] : [
    'Body_Colour','Body_Normal','Body_Spec','Boots_Colour','Boots_Normal','Boots_Spec',
    'Hair_Colour','Hair_Normal','Hair_Spec','Head_Colour','Head_Normal','Head_Spec','sm_FootballKit_Colour'
  ];
  const images = new Map();
  signal.addEventListener('abort', () => textureURLs.forEach(url => URL.revokeObjectURL(url)), {once:true});
  await Promise.all(textures.map(async suffix => {
    const name = '627233654_' + suffix + '.png';
    const image = await fetch(new URL(name, import.meta.url), {signal});
    if (!image.ok) throw Error('Missing model texture ' + name);
    const blob = await image.blob();
    signal.throwIfAborted();
    const url = URL.createObjectURL(blob);
    textureURLs.push(url);
    images.set(name, url);
  }));
  signal.throwIfAborted();
  manager.setURLModifier(path => images.get(path.split(/[\\/]/).pop()) || path);
  await new Promise((resolve, reject) => {
    manager.onLoad = resolve;
    manager.onError = () => reject(Error('Texture decode failed'));
    manager.itemStart('fbx');
    model = new FBXLoader(manager).parse(buffer, '');
    manager.itemEnd('fbx');
  });
  signal.throwIfAborted();
  const bounds = new Box3().setFromObject(model, true);
  const extent = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const scale = 1.8 / extent.y;
  const group = new Group();
  group.scale.setScalar(scale);
  group.position.copy(center).multiplyScalar(-scale);
  group.add(model);
  scene.add(group);
  // FBX exports a broad grey Phong highlight even for diffuse skin and cloth.
  // Use the scanned albedo for color and keep specular detail localized.
  const materials = new Set();
  let triangles = 0;
  model.traverse(node => {
    if (!node.isMesh) return;
    for (const material of [].concat(node.material || [])) materials.add(material);
    triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
  });
  for (const material of materials) {
    if (!material.map) continue;
    material.color.setRGB(1, 1, 1);
    material.specular?.setRGB(.035,.035,.035);
    material.shininess = material.specularMap ? 28 : 18;
  }
  const resize = () => {
    const {clientWidth:w, clientHeight:h} = canvas;
    if (!w || !h) return;
    const oldZoom = homeDistance / (controls.getDistance() || homeDistance);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    homeDistance = .5 * Math.max(1.8, extent.x * scale / camera.aspect) * 1.08 / Math.tan(camera.fov * Math.PI / 360) + extent.z * scale * .5;
    zoom(oldZoom);
    draw();
  };
  camera.position.z = homeDistance;
  controls.addEventListener('change', draw);
  resize(); reset();
  observer = new ResizeObserver(resize);
  observer.observe(canvas);
  return {reset, zoom, setAppearance, setEnvironmentLight, file, metric:'Triangles', count:Math.round(triangles)};
}
