export const annotationVertexShader = `
  attribute vec4 annotationColor;
  attribute vec2 annotationUV;
  varying vec4 vInk;
  varying vec2 vUV;
  varying float vHeight;
  void main() {
    vInk = annotationColor;
    vUV = annotationUV;
    vHeight = position.y;
    gl_Position = vec4(position, 1.0);
  }
`;

export const annotationFragmentShader = `
  uniform sampler2D annotationAtlas;
  uniform float annotationTop;
  varying vec4 vInk;
  varying vec2 vUV;
  varying float vHeight;
  void main() {
    if (vHeight > annotationTop) discard;
    if (vUV.y < -1.5 && mod(vUV.x, 9.0) > 4.0) discard;
    vec4 ink = vUV.y < 0.0 ? vInk : vInk * texture2D(annotationAtlas, vUV);
    if (ink.a == 0.0) discard;
    gl_FragColor = ink;
  }
`;

export function annotationColor(hex) {
  const channel = offset => parseInt(hex.slice(offset, offset+2), 16) / 255;
  return [channel(1), channel(3), channel(5), hex.length === 9 ? channel(7) : 1];
}

export function createAnnotationBatch(labelSpecs, capacity) {
  const atlas = document.createElement('canvas');
  const rowWidth = 54, rowHeight = 23, baseline = 15, padding = 4, density = 2;
  atlas.width = rowWidth * density;
  atlas.height = rowHeight * labelSpecs.length * density;
  const context = atlas.getContext('2d');
  context.scale(density, density);
  context.strokeStyle = '#111b28';
  context.lineWidth = 4;
  context.lineJoin = 'round';
  const labels = labelSpecs.map(({copy, color, size, weight}, index) => {
    context.font = `${weight} ${size}px "Open Sans", Arial, sans-serif`;
    const top = index * rowHeight;
    const width = Math.ceil(context.measureText(copy).width) + 2 * padding;
    context.fillStyle = color;
    context.strokeText(copy, padding, top + baseline);
    context.fillText(copy, padding, top + baseline);
    return {width, u:width / rowWidth, vTop:1 - top * density / atlas.height, vBottom:1 - (top+rowHeight) * density / atlas.height};
  });
  const positions = new Float32Array(capacity * 3);
  const colors = new Float32Array(capacity * 4);
  const uvs = new Float32Array(capacity * 2);
  let count = 0, width, height;

  function vertex(x, y, z, color, opacity, u, v) {
    const position = count * 3, ink = count * 4, uv = count * 2;
    positions[position] = 2*x/width - 1;
    positions[position+1] = 1 - 2*y/height;
    positions[position+2] = z;
    colors[ink] = color[0];
    colors[ink+1] = color[1];
    colors[ink+2] = color[2];
    colors[ink+3] = color[3]*opacity;
    uvs[uv] = u;
    uvs[uv+1] = v;
    count++;
  }

  return {
    atlas, positions, colors, uvs,
    get count() { return count; },
    begin(viewWidth, viewHeight) {
      width = viewWidth;
      height = viewHeight;
      count = 0;
    },
    stroke(a, b, color, weight, dashed = false, opacity = 1) {
      const length = Math.hypot(b.x-a.x, b.y-a.y);
      if (!length || !opacity) return;
      const dx = (b.y-a.y) * weight / (2*length);
      const dy = (a.x-b.x) * weight / (2*length);
      const pattern = dashed ? -2 : -1;
      vertex(a.x+dx, a.y+dy, a.z, color, opacity, 0, pattern);
      vertex(a.x-dx, a.y-dy, a.z, color, opacity, 0, pattern);
      vertex(b.x+dx, b.y+dy, b.z, color, opacity, length, pattern);
      vertex(b.x+dx, b.y+dy, b.z, color, opacity, length, pattern);
      vertex(a.x-dx, a.y-dy, a.z, color, opacity, 0, pattern);
      vertex(b.x-dx, b.y-dy, b.z, color, opacity, length, pattern);
    },
    label(index, {x, y, z}, align, opacity) {
      const label = labels[index];
      const left = x - (align === 'middle' ? label.width/2 : align === 'end' ? label.width-padding : padding);
      const right = left + label.width, top = y - baseline, bottom = top + rowHeight;
      const white = [1, 1, 1, 1];
      vertex(left, top, z, white, opacity, 0, label.vTop);
      vertex(left, bottom, z, white, opacity, 0, label.vBottom);
      vertex(right, top, z, white, opacity, label.u, label.vTop);
      vertex(right, top, z, white, opacity, label.u, label.vTop);
      vertex(left, bottom, z, white, opacity, 0, label.vBottom);
      vertex(right, bottom, z, white, opacity, label.u, label.vBottom);
    }
  };
}
