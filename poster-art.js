import { encode } from './vendor/uqr.js';

const palette = {
  white: '#eff8ff',
  muted: '#b2d1e2',
  ice: '#8cfff3',
  gold: '#ffda8e',
  rule: '#91d4ed68'
};

const displayFace = 'Open Sans Condensed';
const textFace = 'Open Sans';
const tau = Math.PI * 2;
const compactRadar = { x: 95, y: 75, radius: 39, width: 190, height: 142 };

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function radarPoint(index, score, plot, count) {
  const angle = tau * index / count;
  const radius = plot.radius * score / 100;
  return [plot.x + radius * Math.sin(angle), plot.y - radius * Math.cos(angle)];
}

function layoutPoster(art, nav) {
  // Fit the complete composition into a short viewport without crowding the side statistics.
  const height = Math.max(art.clientHeight, 440);
  const scale = art.clientHeight / height;
  const width = art.clientWidth / scale;
  const navBottom = (nav.getBoundingClientRect().bottom - art.getBoundingClientRect().top) / scale;
  const edge = Math.max(14, Math.round(width * .047));
  const bottom = height - parseFloat(getComputedStyle(art).paddingBottom) / scale;
  const compact = height < 480;
  const taglineY = navBottom + (compact ? 4 : 16);
  const nameSize = clamp(width * .108, 29, 47);
  const nameY = taglineY + nameSize + 3;
  const metaY = nameY + 17;
  const radarWidth = compact ? clamp(width * .43, 126, 138) : clamp(width * .45, 154, 191);
  const radarHeight = radarWidth * compactRadar.height / compactRadar.width + 14;
  const footerTop = bottom - radarHeight - 6;
  const modelTop = Math.max(metaY + 11, height * .19);
  const modelBottom = Math.min(height * .744, footerTop - 6);
  const model = { x: width * .10, y: modelTop, width: width * .80, height: Math.max(1, modelBottom - modelTop) };
  const notesStep = clamp(height * .046, compact ? 28 : 34, 39);
  const notesLead = compact ? 14 : 19;
  const notesLine = compact ? 9 : 11;
  const scoreLabelGap = compact ? 12 : 14;
  const scoreDetailGap = compact ? 23 : 27;
  const lastNoteOffset = notesLead + 2 * notesStep + 2 * notesLine - 3;
  const notesY = Math.min(modelTop + model.height * .62, footerTop - lastNoteOffset - (compact ? 7 : 14));
  const numberY = Math.min(modelTop + model.height * .19, notesY - scoreDetailGap - 11);

  return {
    width, height, scale, edge, taglineY, nameSize, nameY, metaY, model, footerTop,
    notesY, notesStep, notesLead, notesLine, numberY, scoreLabelGap, scoreDetailGap,
    radar: { x: width - edge - radarWidth, y: footerTop + 6, width: radarWidth, height: radarHeight },
    honours: { x: edge, y: footerTop + 18, width: width - 2 * edge - radarWidth - 9, height: 101 }
  };
}

function scaleBox({ x, y, width, height }, scale) {
  return { x: x * scale, y: y * scale, width: width * scale, height: height * scale };
}

function putBox(node, box, scale) {
  const { x, y, width, height } = scaleBox(box, scale);
  Object.assign(node.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
}

function sizeCanvas(canvas, { width, height, scale }, ratio) {
  const pixelWidth = Math.round(width * scale * ratio);
  const pixelHeight = Math.round(height * scale * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const context = canvas.getContext('2d');
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  return context;
}

function line(context, x, y, endX, endY, color) {
  context.strokeStyle = color;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(endX, endY);
  context.stroke();
}

function type(context, value, x, y, {
  size = 10, color = palette.white, align = 'left', weight = 600, face = textFace, spacing = 0
} = {}) {
  context.font = `${weight} ${size}px "${face}", sans-serif`;
  context.textAlign = align;
  context.fillStyle = color;
  if ('letterSpacing' in context) context.letterSpacing = `${spacing}px`;
  context.fillText(value, x, y);
}

function drawBackdrop(context, layout, stadium) {
  const { width, height, model } = layout;
  context.fillStyle = '#020711';
  context.fillRect(0, 0, width, height);
  if (stadium.naturalWidth) {
    const scale = Math.max(width / stadium.naturalWidth, height / stadium.naturalHeight);
    const w = stadium.naturalWidth * scale;
    const h = stadium.naturalHeight * scale;
    context.drawImage(stadium, (width - w) / 2, (height - h) * .58, w, h);
  }

  const glowY = model.y + model.height * .39;
  const glow = context.createRadialGradient(width / 2, glowY, 0, width / 2, glowY, width * .69);
  glow.addColorStop(0, '#3cafd95b');
  glow.addColorStop(.55, '#235a9d25');
  glow.addColorStop(1, '#235a9d00');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  const shade = context.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, '#02071143');
  shade.addColorStop(.53, '#02071100');
  shade.addColorStop(.75, '#02071176');
  shade.addColorStop(.91, '#020711f2');
  shade.addColorStop(1, '#020711');
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);

  context.save();
  context.translate(width * .80, model.y + model.height * .47);
  context.rotate(-.10);
  context.font = `700 ${width * .51}px "${displayFace}"`;
  context.textAlign = 'center';
  if ('letterSpacing' in context) context.letterSpacing = '-6px';
  context.fillStyle = '#a1e3ff13';
  context.strokeStyle = '#a5eaff45';
  context.fillText('10', 0, 0);
  context.strokeText('10', 0, 0);
  context.restore();

  const groundY = model.y + model.height * .97;
  context.save();
  context.translate(width / 2, groundY);
  context.scale(1, .16);
  const pool = context.createRadialGradient(0, 0, width * .09, 0, 0, width * .40);
  pool.addColorStop(0, '#001220ba');
  pool.addColorStop(.66, '#1549729f');
  pool.addColorStop(.79, '#71d9ff4d');
  pool.addColorStop(1, '#71d9ff00');
  context.fillStyle = pool;
  context.fillRect(-width * .40, -width * .40, width * .80, width * .80);
  context.restore();
}

function drawAtmosphere(context, { width, height, model }, time) {
  const centreX = width / 2;
  const centreY = model.y + model.height * .44;
  const radiusX = width * .41;
  const radiusY = Math.min(model.height * .43, width * .42);
  const phase = (time % 10) * tau / 10;

  context.save();
  context.globalCompositeOperation = 'screen';
  for (const side of [-1, 1]) {
    const startX = centreX + side * width * .53;
    const startY = height * .326;
    const endX = centreX + Math.sin(phase * 2 + side * 1.4) * width * .27;
    const endY = model.y + model.height * .85;
    const beam = context.createLinearGradient(startX, startY, endX, endY);
    beam.addColorStop(0, '#aaeaff57');
    beam.addColorStop(.53, '#53b8ee27');
    beam.addColorStop(1, '#39a4ee00');
    context.fillStyle = beam;
    context.beginPath();
    context.moveTo(startX, startY);
    context.lineTo(endX - width * .14, endY);
    context.lineTo(endX + width * .14, endY);
    context.fill();
  }

  context.globalCompositeOperation = 'source-over';
  context.strokeStyle = '#8fe7ff47';
  context.beginPath();
  context.ellipse(centreX, centreY, radiusX, radiusY, -.13, 0, tau);
  context.stroke();
  context.setLineDash([3, 6]);
  context.strokeStyle = '#8fe7ff36';
  context.beginPath();
  context.ellipse(centreX, centreY, radiusX * .92, radiusY * .92, -.13, 0, tau);
  context.stroke();
  context.setLineDash([]);

  for (const [offset, color, glow] of [[0, '#bcf8ff', '#59d8ff'], [Math.PI, '#ffdc93', '#fdab51']]) {
    const angle = phase + offset;
    context.strokeStyle = color;
    context.lineWidth = 1.6;
    context.shadowColor = glow;
    context.shadowBlur = 13;
    context.beginPath();
    context.ellipse(centreX, centreY, radiusX, radiusY, -.13, angle, angle + .40);
    context.stroke();
  }
  context.shadowBlur = 0;

  for (let index = 0; index < 42; index++) {
    const angle = index * 2.399963 + Math.sin(phase + index) * .10;
    const radius = .86 + (index % 7) * .065;
    const x = centreX + Math.cos(angle) * radiusX * radius;
    const y = centreY + Math.sin(angle) * radiusY * radius;
    const brightness = (1 + Math.sin(index * 1.7 + phase * 3)) / 2;
    context.globalAlpha = .09 + brightness * .65;
    context.fillStyle = index % 6 ? '#a7e3ff' : '#ffcf83';
    context.beginPath();
    context.arc(x, y, .5 + brightness * 1.15, 0, tau);
    context.fill();
  }
  context.restore();
}

function drawRadar(context, layout, axes, scores) {
  const { x, y, width, height } = layout.radar;
  const scale = width / compactRadar.width;
  const point = (index, score) => radarPoint(index, score, compactRadar, axes.length);
  const polygon = points => {
    context.beginPath();
    points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
    context.closePath();
  };

  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.lineWidth = .8;
  for (const ring of [25, 50, 75, 100]) {
    polygon(axes.map((_, index) => point(index, ring)));
    context.strokeStyle = '#6c9db67f';
    context.stroke();
  }
  axes.forEach((_, index) => line(context, compactRadar.x, compactRadar.y, ...point(index, 100), '#82b5cc65'));
  polygon(scores.map((score, index) => point(index, score)));
  context.fillStyle = '#79f5ed39';
  context.fill();
  context.strokeStyle = '#79f5ed';
  context.lineWidth = 1.65;
  context.stroke();
  axes.forEach(({ label, smallLabel, small, anchor }) => {
    const [x, y] = small;
    (smallLabel || label).forEach((part, index) => {
      type(context, part, x, y + index * 10.5, {
        size: layout.width <= 344 ? 10 : 9.5,
        align: anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left',
        color: '#dceefa'
      });
    });
  });
  context.restore();
  type(context, 'Performance radar · Example', x + width / 2, y + height - 2, {
    size: 8.5, color: palette.muted, align: 'center'
  });
}

function drawInk(context, layout, { clubs, goals, axes, scores, scoring, modelLabel }, flag) {
  const {
    width, edge, taglineY, nameY, nameSize, metaY, numberY, scoreLabelGap, scoreDetailGap,
    notesY, notesStep, notesLead, notesLine, model, footerTop
  } = layout;
  const centre = width / 2;
  const right = width - edge;
  const heading = { size: 9, color: palette.ice, spacing: .9 };
  const tiny = { size: clamp(width * .0225, 8, 9.5), color: palette.muted };
  const copy = { size: clamp(width * .026, 9, 11), color: palette.white };

  context.shadowColor = '#020711';
  context.shadowBlur = 2.5 * context.getTransform().a;
  type(context, 'OWN THE STAGE', centre, taglineY, {
    size: clamp(width * .037, 11, 16), color: palette.ice, face: displayFace, weight: 700, align: 'center', spacing: 2.6
  });
  type(context, 'LIONEL MESSI', centre, nameY, {
    size: nameSize, face: displayFace, weight: 700, align: 'center', spacing: .65
  });
  const meta = 'ARGENTINA  ·  FORWARD  ·  LEFT FOOT';
  context.font = `600 9px "${textFace}"`;
  if ('letterSpacing' in context) context.letterSpacing = '.8px';
  const metaLeft = centre - (context.measureText(meta).width + 22) / 2;
  if (flag.naturalWidth) context.drawImage(flag, metaLeft, metaY - 9, 15, 10);
  type(context, meta, metaLeft + 22, metaY, { size: 9, color: palette.muted, spacing: .8 });

  const [league, worldCup] = scoring;
  const numberStyle = { size: clamp(width * .107, 29, 44), face: displayFace, weight: 700 };
  line(context, edge, numberY - 36, edge + 26, numberY - 36, palette.gold);
  type(context, league.value, edge, numberY, { ...numberStyle, color: palette.gold });
  type(context, league.label, edge, numberY + scoreLabelGap, copy);
  type(context, league.detail, edge, numberY + scoreDetailGap, tiny);

  line(context, right - 26, numberY - 36, right, numberY - 36, palette.ice);
  type(context, worldCup.value, right, numberY, { ...numberStyle, color: palette.ice, align: 'right' });
  type(context, worldCup.label, right, numberY + scoreLabelGap, { ...copy, align: 'right' });
  type(context, worldCup.detail, right, numberY + scoreDetailGap, { ...tiny, align: 'right' });

  type(context, 'CLUB CAREER', edge, notesY, heading);
  type(context, 'SIGNATURE GOALS', right, notesY, { ...heading, align: 'right' });
  const firstNote = notesY + notesLead;
  line(context, edge + 1, firstNote - 7, edge + 1, firstNote + 2 * notesStep + 3, palette.rule);
  clubs.forEach(({ short, years, league }, index) => {
    const y = firstNote + index * notesStep;
    context.fillStyle = index === clubs.length - 1 ? palette.gold : palette.ice;
    context.fillRect(edge, y - 4, 3, 3);
    type(context, short, edge + 8, y, copy);
    type(context, `${years} · ${league}`, edge + 8, y + notesLine, tiny);
  });
  goals.forEach(({ date, opponent, note }, index) => {
    const y = firstNote + index * notesStep - 3;
    type(context, date, right, y, { ...tiny, color: palette.gold, align: 'right', spacing: .35 });
    type(context, opponent, right, y + notesLine, { ...copy, align: 'right' });
    type(context, note, right, y + 2 * notesLine, { ...tiny, align: 'right' });
  });

  const avatarCaptionY = Math.min(model.y + model.height + 10, footerTop - 7);
  type(context, 'Sample · ' + modelLabel, centre, avatarCaptionY, { ...tiny, align: 'center' });
  line(context, edge, footerTop, right, footerTop, palette.rule);
  const honourY = layout.honours.y;
  type(context, 'WORLD CUP CHAMPION', edge, honourY + 9, { ...heading, color: palette.gold });
  type(context, 'QATAR 2022', edge, honourY + 35, {
    size: clamp(width * .071, 20, 30), color: palette.gold, face: displayFace, weight: 700
  });
  line(context, edge, honourY + 46, edge + 33, honourY + 46, palette.rule);
  type(context, 'GOLDEN BALL', edge, honourY + 63, heading);
  type(context, '2014  ·  2022', edge, honourY + 82, {
    size: clamp(width * .043, 13, 18), face: displayFace, weight: 700
  });
  drawRadar(context, layout, axes, scores);
  context.shadowBlur = 0;
}

function posterLinkCode(playerId) {
  const url = new URL('players.html', document.baseURI);
  // A photo saved from a desktop loopback preview must still open on another phone.
  const target = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    ? new URL('https://cloudystormer.github.io/fifademo/players.html') : url;
  // Keep the player in the document URL for scanners that drop the fragment.
  target.searchParams.set('poster', playerId);
  target.hash = 'player/' + playerId;
  return encode(target.href, { ecc: 'Q', border: 4 }).data;
}

function drawScanFooter(context, layout, footerHeight, code) {
  const { width, height, edge } = layout;
  context.fillStyle = '#020711';
  context.fillRect(0, height, width, footerHeight);
  line(context, edge, height, width - edge, height, palette.rule);

  // Paint whole modules in output pixels so the exported quiet zone and edges stay crisp.
  const { a: sx, d: sy } = context.getTransform();
  const moduleSize = Math.max(1, Math.floor((footerHeight - 18) * sy / code.length));
  const size = moduleSize * code.length;
  const x = Math.round(edge * sx);
  const y = Math.round((height + footerHeight / 2) * sy - size / 2);
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = '#fff';
  context.fillRect(x, y, size, size);
  context.fillStyle = '#08121d';
  code.forEach((row, r) => row.forEach((on, c) => {
    if (on) context.fillRect(x + c * moduleSize, y + r * moduleSize, moduleSize, moduleSize);
  }));
  context.restore();
  type(context, 'Scan to view in 3D', (x + size) / sx + 12, height + footerHeight / 2 + 5, {
    size: 16, face: displayFace, color: palette.ice, weight: 700
  });
}

export function mountPosterArtwork(screen, facts, signal) {
  const art = screen.querySelector('.poster-art');
  const nav = screen.querySelector('.poster-nav');
  const arena = art.querySelector('.poster-arena');
  const actor = art.querySelector('.poster-actor');
  const ink = art.querySelector('.poster-ink');
  const radar = art.querySelector('[data-open-poster-panel="radar"]');
  const honours = art.querySelector('[data-open-poster-panel="record"]');
  const backdrop = document.createElement('canvas');
  const scanCode = posterLinkCode(facts.playerId);
  const stadium = new Image();
  const flag = new Image();
  stadium.src = new URL('./assets/poster-night-stadium.jpg', import.meta.url);
  flag.src = new URL('./assets/flags/ar.png', import.meta.url);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const density = Math.min(devicePixelRatio, 2);
  let layout, arenaContext, lastTime = 0, animation;

  function drawScene(time) {
    if (!arenaContext) return;
    arenaContext.drawImage(backdrop, 0, 0, layout.width, layout.height);
    drawAtmosphere(arenaContext, layout, time / 1000);
  }

  function redraw() {
    if (signal.aborted || !art.clientWidth || !art.clientHeight) return;
    layout = layoutPoster(art, nav);
    putBox(radar, layout.radar, layout.scale);
    putBox(honours, layout.honours, layout.scale);
    drawBackdrop(sizeCanvas(backdrop, layout, density), layout, stadium);
    arenaContext = sizeCanvas(arena, layout, density);
    drawScene(lastTime);
    const inkContext = sizeCanvas(ink, layout, density);
    inkContext.clearRect(0, 0, layout.width, layout.height);
    drawInk(inkContext, layout, facts, flag);
  }

  function animate(time) {
    if (time - lastTime > 32) {
      lastTime = time;
      drawScene(time);
    }
    animation = requestAnimationFrame(animate);
  }

  function updateMotion() {
    cancelAnimationFrame(animation);
    if (!motion.matches) animation = requestAnimationFrame(animate);
  }

  const observer = new ResizeObserver(redraw);
  observer.observe(art);
  observer.observe(nav);
  motion.addEventListener('change', updateMotion, { signal });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    cancelAnimationFrame(animation);
  }, { once: true });
  redraw();
  updateMotion();

  const resourceReady = Promise.allSettled([
    stadium.decode(),
    flag.decode(),
    document.fonts.load(`700 40px "${displayFace}"`),
    document.fonts.load(`600 12px "${textFace}"`)
  ]).then(redraw);

  function paintActor(source) {
    if (signal.aborted || !layout) return;
    const context = sizeCanvas(actor, layout, density);
    context.clearRect(0, 0, layout.width, layout.height);
    context.shadowColor = '#59b9ffb0';
    context.shadowBlur = 12 * density;
    context.drawImage(source, 0, 0, layout.width, layout.height);
    context.shadowBlur = 0;
  }

  function capture() {
    const frame = document.createElement('canvas');
    const footerHeight = clamp(layout.width * .28, 100, 124);
    const exportLayout = { ...layout, height: layout.height + footerHeight };
    const outputScale = Math.min(3, 4096 / (Math.max(layout.width, exportLayout.height) * layout.scale));
    const context = sizeCanvas(frame, exportLayout, outputScale);
    context.drawImage(arena, 0, 0, layout.width, layout.height);
    context.drawImage(actor, 0, 0, layout.width, layout.height);
    // Keep the visible light phase and pose while composing sharper text for the PNG.
    drawInk(context, layout, facts, flag);
    drawScanFooter(context, layout, footerHeight, scanCode);
    return new Promise((resolve, reject) => frame.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export the poster as PNG'));
    }, 'image/png'));
  }

  return { resourceReady, paintActor, capture, getFraming: () => layout && scaleBox(layout.model, layout.scale) };
}
