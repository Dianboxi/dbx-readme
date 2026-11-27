/* Banner Studio's offline picture-to-ASCII renderer.
   Port of examples/deepseek-harness/generate.py so the editor previews the
   shipped banner: sample the art on a coarse grid, keep the ink lines, then
   draw one dot per cell with ordered dithering over the fade band. */
const sceneDefaults = {
  width: 1440, height: 440, cell: 6, radius: 0.46, glyphs: 'dots', side: 'right',
  scale: 1.18, crop: 0.1, offset: 0, fadeStart: 0.34, fadeEnd: 0.65, scrim: 0.48,
  brightness: 1.05, gamma: 1.18, saturation: 1.23, clarity: 1.1, glow: 0.21,
  eyebrow: '>_ DSH', title: 'DeepSeek\nHarness', subtitle: '为终端而生的智能体框架',
  tagline: 'AN AGENT HARNESS FOR YOUR TERMINAL', titleSize: 82, titleX: 84, titleY: 0, titleFade: 0.10,
};

const sceneControls = [
  ['layout', 'width', '画布宽度', 320, 2000, 1],
  ['layout', 'height', '画布高度', 160, 800, 1],
  ['layout', 'side', '主体位置', { right: '靠右 · 文字靠左', left: '靠左 · 文字靠右' }],
  ['layout', 'scale', '图片缩放', 1, 2, 0.01],
  ['layout', 'crop', '垂直裁切位置', 0, 1, 0.01],
  ['layout', 'offset', '主体横移', -300, 300, 1],
  ['screen', 'glyphs', '绘制方式', { dots: '彩色圆点', shade: '亮度字符' }],
  ['screen', 'cell', '网格间距', 3, 24, 1],
  ['screen', 'radius', '圆点最大半径比例', 0.15, 0.5, 0.01],
  ['screen', 'brightness', '网点亮度', 0.25, 2, 0.01],
  ['screen', 'gamma', '亮度曲线 γ', 0.4, 2.5, 0.01],
  ['screen', 'saturation', '饱和度', 0, 2, 0.01],
  ['screen', 'clarity', '局部轮廓', 0, 2, 0.01],
  ['screen', 'glow', '微光', 0, 0.65, 0.01],
  ['fade', 'fadeStart', '留白范围', 0, 0.48, 0.01],
  ['fade', 'fadeEnd', '点阵达到全密度', 0.5, 1, 0.01],
  ['fade', 'scrim', '文字区遮罩强度', 0, 1, 0.01],
  ['type', 'eyebrow', '眉标', 36],
  ['type', 'title', '主标题（最多两行）', 100],
  ['type', 'subtitle', '中文副标题', 70],
  ['type', 'tagline', '英文副标题', 90],
  ['type', 'titleSize', '主标题字号', 24, 136, 1],
  ['type', 'titleX', '文字侧边距', 0, 240, 1],
  ['type', 'titleY', '文字垂直偏移', -80, 80, 1],
  ['type', 'titleFade', '主标题靠图一侧压暗', 0, 0.35, 0.01],
];

const SCENE_SUPERSAMPLE = 3;
const sceneClamp = (value) => Math.max(0, Math.min(1, value));
function sceneEase(value) {
  const t = sceneClamp(value);
  return t * t * (3 - 2 * t);
}

const sceneBayer = [
  [0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21],
];

function sceneCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/* Draw the art into a cols×rows cell grid at 3× resolution, then reduce each
   cell to mean colour / mean ink / darkest ink so hairlines survive. */
function sampleScene(image, options, cols, rows) {
  const scale = SCENE_SUPERSAMPLE;
  const sample = sceneCanvas(cols * scale, rows * scale);
  const ctx = sample.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  if (!image) return { ctx, cols, rows, scale };
  const { width, height, scale: artScale, crop, side, offset } = options;
  const cropHeight = image.naturalHeight / artScale;
  const artWidth = image.naturalWidth * height / cropHeight * cols / width;
  const cropY = (image.naturalHeight - cropHeight) * crop;
  const artX = cols - artWidth + offset * cols / width * (side === 'right' ? 1 : -1);
  if (side === 'left') {
    ctx.translate(cols * scale, 0);
    ctx.scale(-1, 1);
  }
  if (artX > 0) ctx.drawImage(image, 0, cropY, 1, cropHeight, 0, 0, artX * scale, rows * scale);
  if (artX + artWidth < cols) {
    ctx.drawImage(image, image.naturalWidth - 1, cropY, 1, cropHeight,
      (artX + artWidth) * scale, 0, (cols - artX - artWidth) * scale, rows * scale);
  }
  ctx.drawImage(image, 0, cropY, image.naturalWidth, cropHeight,
    artX * scale, 0, artWidth * scale, rows * scale);
  return { ctx, cols, rows, scale };
}

function drawSceneArt(image, options, light, palette) {
  const { width, height, cell, side, fadeStart, fadeEnd, gamma, clarity, saturation, brightness } = options;
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const { ctx: source, scale } = sampleScene(image, options, cols, rows);
  const pixels = source.getImageData(0, 0, cols * scale, rows * scale).data;
  const lum = new Float32Array(cols * rows);
  const mean = new Float32Array(cols * rows * 3);
  const dark = new Float32Array(cols * rows);
  const alpha = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const i = y * cols + x;
      let r = 0, g = 0, b = 0, a = 0, lowest = 1;
      for (let sy = 0; sy < scale; sy += 1) {
        for (let sx = 0; sx < scale; sx += 1) {
          const o = ((y * scale + sy) * cols * scale + (x * scale + sx)) * 4;
          r += pixels[o]; g += pixels[o + 1]; b += pixels[o + 2]; a += pixels[o + 3];
          lowest = Math.min(lowest, (0.2126 * pixels[o] + 0.7152 * pixels[o + 1] + 0.0722 * pixels[o + 2]) / 255);
        }
      }
      const n = scale * scale;
      mean[i * 3] = r / n; mean[i * 3 + 1] = g / n; mean[i * 3 + 2] = b / n;
      alpha[i] = a / n / 255;
      lum[i] = (0.2126 * mean[i * 3] + 0.7152 * mean[i * 3 + 1] + 0.0722 * mean[i * 3 + 2]) / 255;
      dark[i] = lowest;
    }
  }
  // Local mean of the tone field ≈ GaussianBlur(2.5 cells) in the Python pass,
  // which is what restores eyes, lips and hairlines at this grid size.
  const local = new Float32Array(lum.length);
  const radius = 3;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      let sum = 0, n = 0;
      for (let dy = -radius; dy <= radius; dy += 1) {
        const yy = Math.min(rows - 1, Math.max(0, y + dy));
        for (let dx = -radius; dx <= radius; dx += 1) {
          sum += lum[yy * cols + Math.min(cols - 1, Math.max(0, x + dx))];
          n += 1;
        }
      }
      local[y * cols + x] = sum / n;
    }
  }
  const tones = new Float32Array(lum.length);
  const ratio = new Float32Array(lum.length);
  const grades = [];
  const distance = (x) => (side === 'right' ? x : 1 - x);
  for (let i = 0; i < tones.length; i += 1) {
    tones[i] = sceneClamp(sceneClamp(lum[i] + clarity * (lum[i] - local[i])) ** gamma);
    ratio[i] = Math.min(1, Math.max(0.14, dark[i] / Math.max(lum[i], 0.06)));
    const x = i % cols;
    if (distance(x / (cols - 1)) >= fadeStart && alpha[i] > 0) grades.push(tones[i]);
  }
  grades.sort((a, b) => a - b);
  const low = grades[Math.floor(grades.length * 0.04)] ?? 0;
  const high = grades[Math.floor(grades.length * 0.998)] ?? 1;
  const span = high - low;

  const art = sceneCanvas(width, height);
  const dots = sceneCanvas(width, height);
  const ctx = art.getContext('2d');
  const ink = dots.getContext('2d');
  const shade = '.:-=+ox%#@';
  ink.font = `${cell}px monospace`;
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  let count = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const i = y * cols + x;
      const fade = sceneEase((distance(x / (cols - 1)) - fadeStart) / (fadeEnd - fadeStart));
      if (alpha[i] === 0 || (sceneBayer[y % 8][x % 8] + 0.5) / 64 >= fade) continue;
      let level = span > 0.015 ? sceneClamp((tones[i] - low) / span) : tones[i];
      level = level * (1 - 0.22 * level ** 3) * 0.94 * (0.42 + 0.58 * ratio[i]);
      const amount = level * (0.55 + 0.45 * fade);
      if (amount < 0.012) continue;
      const radiusFraction = Math.min(0.47, options.radius * Math.min(1, amount) ** 0.62);
      const coverage = Math.min(1, Math.PI * radiusFraction ** 2);
      const lift = 0.32 + 0.68 * coverage;
      const peak = Math.max(1, mean[i * 3], mean[i * 3 + 1], mean[i * 3 + 2]);
      const gain = brightness * (0.55 + 0.45 * fade) * (0.28 + 0.72 * Math.sqrt(lift)) * (1 - 0.18 * Math.min(1, amount) ** 2);
      const rgb = [0, 1, 2].map((channel) => {
        const base = mean[i * 3 + channel];
        const mixed = lum[i] * 255 + (base - lum[i] * 255) * saturation;
        const hue = sceneClamp(mixed / peak);
        return Math.round(255 * (light ? sceneClamp(0.14 + 0.62 * hue) : sceneClamp(hue * gain)));
      });
      ink.fillStyle = `rgb(${rgb.join(',')})`;
      const px = (x + 0.5) * cell;
      const py = (y + 0.5) * cell;
      if (options.glyphs === 'dots') {
        ink.beginPath();
        ink.arc(px, py, cell * radiusFraction, 0, Math.PI * 2);
        ink.fill();
      } else {
        ink.fillText(shade[Math.floor(sceneClamp(amount) * (shade.length - 1))], px, py);
      }
      count += 1;
    }
  }
  ctx.fillStyle = light ? palette.background : '#040a14';
  ctx.fillRect(0, 0, width, height);
  if (options.glow && !light) {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = options.glow;
    ctx.filter = 'blur(2.6px)';
    ctx.drawImage(dots, 0, 0);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.drawImage(dots, 0, 0);
  if (options.scrim > 0) {
    const mask = ctx.createLinearGradient(side === 'right' ? 0 : width, 0, side === 'right' ? width : 0, 0);
    const maskColor = light ? '255,255,255' : '0,0,0';
    mask.addColorStop(0, `rgba(${maskColor},${options.scrim})`);
    mask.addColorStop(fadeStart, `rgba(${maskColor},${options.scrim * 0.88})`);
    mask.addColorStop(fadeEnd, `rgba(${maskColor},0)`);
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, width, height);
  }
  return { art, count, cols, rows };
}

function drawSceneText(target, options, light, palette) {
  const { width, height, side, fadeStart, titleX, titleY, titleFade, titleSize } = options;
  const scale = height / 440;
  const right = side === 'left';
  const margin = Math.min(titleX * scale, width * 0.16);
  const x = right ? width - margin : margin;
  const available = Math.max(1, width * Math.max(0.30, fadeStart) - margin);
  const titleLines = options.title.split(/\r?\n/).slice(0, 2);
  const large = 'Anton Studio, Impact, "Arial Narrow", sans-serif';
  const small = 'Space Grotesk Studio, sans-serif';
  const chinese = 'Glow Sans Studio, "Microsoft YaHei", "PingFang SC", sans-serif';
  const items = [
    [options.eyebrow, 106, 20, small, light ? palette.foreground : '#6fe0f2'],
    [titleLines[0], titleLines.length > 1 ? 226 : 278, titleSize, large, light ? '#10243c' : '#f2f8ff', true],
    [titleLines[1], 318, titleSize, large, light ? '#285d91' : '#8ec2ff', true],
    [options.subtitle, 364, 26, chinese, light ? '#1b3654' : '#dae9f8'],
    [options.tagline, 396, 15, small, light ? '#36526b' : '#8fa9c8'],
  ];
  target.save();
  target.textAlign = right ? 'right' : 'left';
  target.textBaseline = 'alphabetic';
  for (const [text, bottom, size, family, color, isTitle] of items) {
    if (!text?.trim()) continue;
    const y = (bottom + titleY) * scale;
    target.font = `${size * scale}px ${family}`;
    const measured = target.measureText(text).width;
    target.font = `${size * scale * Math.min(1, available / Math.max(1, measured))}px ${family}`;
    const textWidth = target.measureText(text).width;
    target.fillStyle = color;
    if (isTitle && titleFade > 0) {
      const edge = right ? x - textWidth : x + textWidth;
      const gradient = target.createLinearGradient(edge + (right ? 1 : -1) * Math.min(60 * scale, textWidth), 0, edge, 0);
      const factor = light ? 1 : 0.35;
      const rgb = color.slice(1).match(/../g).map((channel) => Math.round(parseInt(channel, 16) * (1 - titleFade * factor)));
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, `rgb(${rgb.join(',')})`);
      target.fillStyle = gradient;
    }
    target.fillText(text, x, y);
  }
  target.restore();
}
