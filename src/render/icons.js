// 8x8 pixel-art icons for the shop, drawn from small text grids.
// Each character is a palette key; '.' is transparent.

const PALETTE = {
  k: '#181425', // outline
  w: '#ffffff',
  g: '#fee761', // gold
  o: '#f77622', // orange
  r: '#e43b44',
  b: '#0099db', // blue
  c: '#2ce8f5', // cyan
  n: '#63c74d', // green
  s: '#e8b796', // skin
  h: '#733e39', // hair
  l: '#c0cbdc', // light grey
  d: '#5a6988', // dark grey
};

export const ICONS = {
  hire: [
    '..hhhh..',
    '.hssssh.',
    '.hsksks.',
    '..ssss..',
    '.bbbbbb.',
    'bbbwwbbb',
    'bbbbrbbb',
    'bbbbbbbb',
  ],
  training: [ // mortarboard
    '...kk...',
    '..kkkk..',
    '.kkkkkk.',
    'kkkkkkkk',
    '.kk..kk.',
    '.kk..kkg',
    '.k...k.g',
    '......gg',
  ],
  frontier: [ // sparkle
    '...cc...',
    '...cc...',
    '.c.cc.c.',
    'cccwwccc',
    'cccwwccc',
    '.c.cc.c.',
    '...cc...',
    '...cc...',
  ],
  autoApprove: [ // checked box
    'kkkkkkkk',
    'knnnnnnk',
    'knnnnwnk',
    'knnnwwnk',
    'kwnwwnnk',
    'knwwnnnk',
    'knnwnnnk',
    'kkkkkkkk',
  ],
  asdlc: [ // robot head
    '...gg...',
    '...ll...',
    '.llllll.',
    'lkclcklk',
    'lllllll.',
    'lkkkkkl.',
    '.llllll.',
    '..d..d..',
  ],
};

const cache = new Map();

/** A data URL for the icon, drawn once. Scale it up with CSS using pixelated rendering. */
export function iconUrl(name) {
  let url = cache.get(name);
  if (url) return url;
  const rows = ICONS[name];
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 8;
  const g = c.getContext('2d');
  rows.forEach((row, y) => {
    for (let x = 0; x < 8; x++) {
      const color = PALETTE[row[x]];
      if (!color) continue;
      g.fillStyle = color;
      g.fillRect(x, y, 1, 1);
    }
  });
  url = c.toDataURL();
  cache.set(name, url);
  return url;
}

/** An <img> element for the icon. */
export function iconImg(name) {
  const img = document.createElement('img');
  img.className = 'shop-icon';
  img.src = iconUrl(name);
  img.alt = '';
  img.width = 32;
  img.height = 32;
  return img;
}
