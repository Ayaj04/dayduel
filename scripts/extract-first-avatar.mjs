// Extract the already separated cells at native resolution for clearer mobile rendering.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanFrames } from '../src/avatars/cleanFrames.ts';

const { PNG } = createRequire(import.meta.url)('pngjs');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePaths = {
  basic: 'basic-clean.png',
  workFun: 'work-fun-clean.png',
  sports: 'sports-clean.png',
  reactions: 'reactions-clean.png',
  misc: 'misc-clean.png',
};
const sheets = Object.fromEntries(Object.entries(sourcePaths).map(([key, name]) =>
  [key, PNG.sync.read(readFileSync(path.join(root, 'assets', 'avatars', name)))]));
const output = path.join(root, 'assets', 'avatars', 'first');
mkdirSync(output, { recursive: true });

for (const [pose, { sheet, frame }] of Object.entries(cleanFrames)) {
  const source = sheets[sheet];
  const [x, y, width, height] = frame;
  if (x < 0 || y < 0 || x + width > source.width || y + height > source.height)
    throw new Error(`Invalid frame: ${pose}`);
  const sprite = new PNG({ width, height });
  for (let row = 0; row < height; row++) {
    const start = ((y + row) * source.width + x) * 4;
    source.data.copy(sprite.data, row * width * 4, start, start + width * 4);
  }
  writeFileSync(path.join(output, `${pose}.png`), PNG.sync.write(sprite));
}

const entries = Object.keys(cleanFrames).map((pose) =>
  `  ${pose}: require('../../assets/avatars/first/${pose}.png'),`).join('\n');
writeFileSync(path.join(root, 'src', 'avatars', 'firstAssets.ts'),
  `import type { StickerPose } from './catalog';\n\n` +
  `// Native-resolution cells from the supplied first avatar sheets.\n` +
  `export const firstAssets: Record<StickerPose, number> = {\n${entries}\n};\n`);
console.log(`Extracted ${Object.keys(cleanFrames).length} first-avatar stickers to ${output}`);
