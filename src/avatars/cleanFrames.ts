import type { StickerPose } from './catalog';

export type CleanSheet = 'basic' | 'workFun' | 'sports' | 'reactions' | 'misc';
export type CleanFrame = { sheet: CleanSheet; frame: readonly [number, number, number, number] };
export const cleanSheetSizes: Record<CleanSheet, readonly [number, number]> = {
  basic: [1261, 1247],
  workFun: [1312, 1199],
  sports: [1312, 1199],
  reactions: [1536, 1024],
  misc: [1536, 1024],
};

const frames: Partial<Record<StickerPose, CleanFrame>> = {};

function addGrid(sheet: CleanSheet, poses: StickerPose[], columns: number[], rows: number[]) {
  if (poses.length !== (columns.length - 1) * (rows.length - 1)) {
    throw new Error(`Invalid ${sheet} sticker grid`);
  }
  poses.forEach((pose, index) => {
    const column = index % (columns.length - 1);
    const row = Math.floor(index / (columns.length - 1));
    frames[pose] = {
      sheet,
      frame: [
        columns[column]!,
        rows[row]!,
        columns[column + 1]! - columns[column]!,
        rows[row + 1]! - rows[row]!,
      ],
    };
  });
}

addGrid(
  'basic',
  [
    'standing',
    'handsInPocket',
    'walking',
    'thumbsUp',
    'pointing',
    'sittingChair',
    'sittingFloor',
    'thinking',
    'relaxing',
  ],
  [0, 420, 840, 1261],
  [0, 416, 832, 1247],
);

addGrid(
  'workFun',
  [
    'studying',
    'onLaptop',
    'coding',
    'focusMode',
    'burnout',
    'procrastinating',
    'scrolling',
    'gaming',
    'bingeWatching',
  ],
  [0, 437, 875, 1312],
  [0, 480, 860, 1199],
);

addGrid(
  'sports',
  [
    'workout',
    'strengthTraining',
    'weightLifting',
    'running',
    'cycling',
    'cricket',
    'football',
    'badminton',
    'sportsWin',
  ],
  [0, 437, 875, 1312],
  [0, 390, 780, 1199],
);

addGrid(
  'reactions',
  [
    'happy',
    'excited',
    'proud',
    'focused',
    'stressed',
    'frustrated',
    'confused',
    'surprised',
    'sleepy',
  ],
  [0, 512, 1024, 1536],
  [0, 341, 682, 1024],
);

addGrid(
  'misc',
  ['portrait', 'daydreaming', 'relaxed', 'goalDone', 'streak', 'teamPartner'],
  [0, 512, 1024, 1536],
  [0, 512, 1024],
);

export const cleanFrames = frames as Record<StickerPose, CleanFrame>;
