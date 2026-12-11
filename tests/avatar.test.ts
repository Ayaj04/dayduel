import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  hasCharacterAvatar,
  poseForGoal,
  poseForToday,
  SOUTH_ASIAN_AVATAR,
  SOUTH_ASIAN_AVATAR_2,
  stickerGroups,
  stickers,
} from '../src/avatars/catalog.ts';
import { cleanFrames, cleanSheetSizes } from '../src/avatars/cleanFrames.ts';
import { secondPoseFor, secondSheetSize, secondStickerGroups, secondStickers } from '../src/avatars/second.ts';

const png = (createRequire(import.meta.url)('pngjs') as {
  PNG: { sync: { read: (data: Buffer) => { width: number; height: number; data: Buffer } } };
}).PNG;

test('every supplied sticker has a valid crop and appears once in the gallery', () => {
  const poses = stickerGroups.flatMap((group) => group.poses);
  assert.equal(poses.length, 41);
  assert.equal(new Set(poses).size, poses.length);
  assert.deepEqual(
    poses.toSorted(),
    Object.keys(stickers)
      .filter((pose) => pose !== 'portrait')
      .toSorted(),
  );
  for (const {
    frame: [x, y, width, height],
  } of Object.values(stickers)) {
    assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0);
    assert.ok(x + width <= 1536 && y + height <= 1024);
  }
  assert.deepEqual(Object.keys(cleanFrames).toSorted(), Object.keys(stickers).toSorted());
  for (const {
    sheet,
    frame: [x, y, width, height],
  } of Object.values(cleanFrames)) {
    const [sheetWidth, sheetHeight] = cleanSheetSizes[sheet];
    assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0);
    assert.ok(x + width <= sheetWidth && y + height <= sheetHeight);
  }
});

test('the selected character uses contextual goal poses', () => {
  assert.equal(hasCharacterAvatar(SOUTH_ASIAN_AVATAR), true);
  assert.equal(hasCharacterAvatar(SOUTH_ASIAN_AVATAR_2), true);
  assert.equal(hasCharacterAvatar('default'), false);
  assert.equal(poseForGoal('exercise', false, 'Morning run'), 'running');
  assert.equal(poseForGoal('exercise', false, 'Cycling'), 'cycling');
  assert.equal(poseForGoal('extracurricular', false, 'Cricket practice'), 'cricket');
  assert.equal(poseForGoal('work', false, 'Write code'), 'coding');
  assert.equal(poseForGoal('health', false, 'Meditation'), 'relaxed');
  assert.equal(poseForGoal('exercise', true, 'Morning run'), 'sportsWin');
  assert.equal(poseForGoal('study', true, 'Reading'), 'goalDone');
});

test('second avatar displays every supplied pose and maps contextual reactions', () => {
  const poses = secondStickerGroups.flatMap((group) => group.poses);
  assert.equal(poses.length, 26);
  assert.equal(new Set(poses).size, poses.length);
  assert.deepEqual(
    poses.toSorted(),
    Object.keys(secondStickers).filter((pose) => pose !== 'portrait' && pose !== 'fullFigure').toSorted(),
  );
  for (const { frame: [x, y, width, height] } of Object.values(secondStickers)) {
    assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0);
    assert.ok(x + width <= secondSheetSize[0] && y + height <= secondSheetSize[1]);
  }
  assert.deepEqual(Object.keys(secondPoseFor).toSorted(), Object.keys(stickers).toSorted());
  for (const pose of Object.values(secondPoseFor)) assert.ok(pose in secondStickers);
  assert.equal(secondPoseFor[poseForGoal('study', false, 'Read a book')], 'studying');
  assert.equal(secondPoseFor[poseForGoal('food', false, 'Healthy meals')], 'meal');
  assert.equal(secondPoseFor[poseForToday({ holiday: false, pendingDares: 1, allGoalsMet: false, streak: 0, hour: 9 })], 'shocked');
});

test('second avatar assets are isolated at native resolution', () => {
  for (const [pose, sticker] of Object.entries(secondStickers)) {
    const asset = png.sync.read(readFileSync(new URL(`../assets/avatars/second/${pose}.png`, import.meta.url)));
    assert.equal(asset.width, sticker.frame[2], `${pose} width`);
    assert.equal(asset.height, sticker.frame[3], `${pose} height`);
  }
  const thinking = png.sync.read(readFileSync(new URL('../assets/avatars/second/thinking.png', import.meta.url)));
  for (let y = 0; y < thinking.height; y++) {
    for (let x = 122; x < thinking.width; x++)
      assert.equal(thinking.data[(y * thinking.width + x) * 4 + 3], 0, 'Thinking must not contain the next sticker');
  }
});

test('first avatar uses individual native-resolution stickers', () => {
  for (const [pose, { frame }] of Object.entries(cleanFrames)) {
    const asset = png.sync.read(readFileSync(new URL(`../assets/avatars/first/${pose}.png`, import.meta.url)));
    assert.equal(asset.width, frame[2], `${pose} width`);
    assert.equal(asset.height, frame[3], `${pose} height`);
  }
});

test('holiday, win and dare reactions take priority over time of day', () => {
  const base = { holiday: false, pendingDares: 0, allGoalsMet: false, streak: 0, hour: 9 };
  assert.equal(poseForToday(base), 'standing');
  assert.equal(poseForToday({ ...base, hour: 20 }), 'thinking');
  assert.equal(poseForToday({ ...base, streak: 4 }), 'streak');
  assert.equal(poseForToday({ ...base, pendingDares: 1 }), 'surprised');
  assert.equal(poseForToday({ ...base, allGoalsMet: true, pendingDares: 1 }), 'goalDone');
  assert.equal(poseForToday({ ...base, holiday: true, allGoalsMet: true }), 'relaxing');
});
