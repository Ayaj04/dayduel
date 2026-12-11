// Keep each supplied sticker's own connected artwork, without resampling its pixels.
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');

const root = path.join(__dirname, '..');
const source = PNG.sync.read(fs.readFileSync(path.join(root, 'assets/avatars/south-asian-second.png')));
const catalog = fs.readFileSync(path.join(root, 'src/avatars/second.ts'), 'utf8');
const output = path.join(root, 'assets/avatars/second');
fs.mkdirSync(output, { recursive: true });

// Indices refer to connected alpha regions, ordered by area. Small detached marks
// belong to some poses; neighboring characters are intentionally excluded.
const keepRegions = {
  portrait: [0, 1, 2, 3], fullFigure: [0, 1, 2, 3], standing: [0],
  waving: [0, 1, 2, 3], walking: [0], laptop: [0], studying: [0, 1, 2],
  coffee: [0, 1, 2], working: [0], gaming: [0, 1, 2, 3], lounging: [0],
  sleeping: [0, 1, 2, 3], meal: [0, 1], dumbbell: [0], pushup: [0],
  running: [0, 3, 4, 5, 6, 7], stretching: [0], meditation: [0],
  badminton: [0, 1], cheering: [0, 1, 2, 3], thumbsUp: [0],
  heart: [0, 1], cool: [0, 2], thinking: [0, 2, 3], shocked: [0, 1],
  facepalm: [0], upset: [0], laughing: [0],
};

function extract(name, x, y, width, height) {
  if (x < 0 || y < 0 || x + width > source.width || y + height > source.height)
    throw new Error(`Invalid frame: ${name}`);
  const sprite = new PNG({ width, height });
  for (let row = 0; row < height; row++) {
    const start = ((y + row) * source.width + x) * 4;
    source.data.copy(sprite.data, row * width * 4, start, start + width * 4);
  }
  const count = width * height;
  const labels = new Int32Array(count).fill(-1);
  const components = [];
  const queue = new Int32Array(count);
  for (let start = 0; start < count; start++) {
    if (labels[start] !== -1 || sprite.data[start * 4 + 3] < 16) continue;
    const id = components.length;
    let head = 0, tail = 1;
    queue[0] = start;
    labels[start] = id;
    while (head < tail) {
      const point = queue[head++], px = point % width, py = Math.floor(point / width);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (labels[next] === -1 && sprite.data[next * 4 + 3] >= 16) {
          labels[next] = id;
          queue[tail++] = next;
        }
      }
    }
    components.push({ id, area: tail });
  }
  const ranked = components.sort((a, b) => b.area - a.area);
  const wanted = keepRegions[name];
  if (!wanted || wanted.some((index) => !ranked[index])) throw new Error(`Missing region: ${name}`);
  const keptIds = new Set(wanted.map((index) => ranked[index].id));
  const mask = new Uint8Array(count);
  for (let i = 0; i < count; i++) if (keptIds.has(labels[i])) mask[i] = 1;
  // Retain one-pixel antialiasing around the selected regions.
  const smoothMask = mask.slice();
  for (let i = 0; i < count; i++) {
    if (mask[i] || sprite.data[i * 4 + 3] === 0 || sprite.data[i * 4 + 3] >= 16) continue;
    const px = i % width, py = Math.floor(i / width);
    for (let dy = -1; dy <= 1 && !smoothMask[i]; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = px + dx, ny = py + dy;
      if (nx >= 0 && ny >= 0 && nx < width && ny < height && mask[ny * width + nx]) {
        smoothMask[i] = 1;
        break;
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const px = i % width, py = Math.floor(i / width);
    const strayLoungingRay = name === 'lounging' && px < 6 && py < 130;
    if (!smoothMask[i] || strayLoungingRay) sprite.data.fill(0, i * 4, i * 4 + 4);
  }
  fs.writeFileSync(path.join(output, `${name}.png`), PNG.sync.write(sprite));
}

const frames = [...catalog.matchAll(/^  (\w+): \{ label: '[^']+', frame: \[(\d+), (\d+), (\d+), (\d+)\] \},$/gm)];
if (frames.length !== Object.keys(keepRegions).length) throw new Error('Sticker catalog changed; review region selection.');
for (const [, name, x, y, width, height] of frames)
  extract(name, Number(x), Number(y), Number(width), Number(height));
console.log(`Extracted ${frames.length} isolated stickers to ${output}`);
