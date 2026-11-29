#!/usr/bin/env node
'use strict';

/*
 * THE DAILY LEDGER — a broadsheet frontpage for Saturday 28 November 2026.
 * Pure Node.js stdlib: no dependencies, no network, no fonts, deterministic.
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------
const PAPER = [247, 243, 231];
const INK = [30, 27, 24];
const SUBINK = [62, 58, 52];
const RULE = [30, 27, 24];
const FAINT = [196, 189, 172];
const LAND = [214, 206, 188];
const LAND_EDGE = [168, 160, 145];
const RED = [168, 32, 38];

// ---------------------------------------------------------------------------
// Framebuffer
// ---------------------------------------------------------------------------
class Framebuffer {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 3);
  }

  fill(color) {
    const d = this.data;
    for (let i = 0; i < d.length; i += 3) {
      d[i] = color[0];
      d[i + 1] = color[1];
      d[i + 2] = color[2];
    }
  }

  set(x, y, color) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.data[i] = color[0];
    this.data[i + 1] = color[1];
    this.data[i + 2] = color[2];
  }

  fillRect(x, y, w, h, color) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w));
    const y1 = Math.min(this.h, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) this.set(xx, yy, color);
    }
  }

  strokeRect(x, y, w, h, color) {
    this.fillRect(x, y, w, 1, color);
    this.fillRect(x, y + h - 1, w, 1, color);
    this.fillRect(x, y, 1, h, color);
    this.fillRect(x + w - 1, y, 1, h, color);
  }

  /** Filled ellipse with integer scanlines (deterministic). */
  fillEllipse(cx, cy, rx, ry, color) {
    if (rx <= 0 || ry <= 0) return;
    for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
      const t = 1 - (dy * dy) / (ry * ry);
      if (t <= 0) continue;
      const dx = Math.floor(rx * Math.sqrt(t));
      this.fillRect(Math.round(cx - dx), Math.round(cy + dy), dx * 2 + 1, 1, color);
    }
  }

  fillCircle(cx, cy, r, color) {
    this.fillEllipse(cx, cy, r, r, color);
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font (row-major, one hex nibble per row of five pixels)
// ---------------------------------------------------------------------------
const FONT = {
  A: '0E 11 11 1F 11 11 11', B: '1E 11 11 1E 11 11 1E',
  C: '0E 11 10 10 10 11 0E', D: '1E 11 11 11 11 11 1E',
  E: '1F 10 10 1E 10 10 1F', F: '1F 10 10 1E 10 10 10',
  G: '0E 11 10 17 11 11 0F', H: '11 11 11 1F 11 11 11',
  I: '0E 04 04 04 04 04 0E', J: '07 02 02 02 02 12 0C',
  K: '11 12 14 18 14 12 11', L: '10 10 10 10 10 10 1F',
  M: '11 1B 15 15 11 11 11', N: '11 19 15 13 11 11 11',
  O: '0E 11 11 11 11 11 0E', P: '1E 11 11 1E 10 10 10',
  Q: '0E 11 11 11 15 12 0D', R: '1E 11 11 1E 14 12 11',
  S: '0F 10 10 0E 01 01 1E', T: '1F 04 04 04 04 04 04',
  U: '11 11 11 11 11 11 0E', V: '11 11 11 11 11 0A 04',
  W: '11 11 11 15 15 1B 11', X: '11 11 0A 04 0A 11 11',
  Y: '11 11 0A 04 04 04 04', Z: '1F 01 02 04 08 10 1F',

  a: '00 00 0E 01 0F 11 0F', b: '10 10 16 19 11 11 1E',
  c: '00 00 0E 10 10 11 0E', d: '01 01 0D 13 11 11 0F',
  e: '00 00 0E 11 1F 10 0E', f: '06 09 08 1C 08 08 08',
  g: '00 0F 11 11 0F 01 0E', h: '10 10 16 19 11 11 11',
  i: '04 00 0C 04 04 04 0E', j: '02 00 06 02 02 12 0C',
  k: '10 10 12 14 18 14 12', l: '0C 04 04 04 04 04 0E',
  m: '00 00 1A 15 15 11 11', n: '00 00 16 19 11 11 11',
  o: '00 00 0E 11 11 11 0E', p: '00 00 1E 11 1E 10 10',
  q: '00 00 0D 13 0F 01 01', r: '00 00 16 19 10 10 10',
  s: '00 00 0F 10 0E 01 1E', t: '08 08 1C 08 08 09 06',
  u: '00 00 11 11 11 13 0D', v: '00 00 11 11 11 0A 04',
  w: '00 00 11 11 15 15 0A', x: '00 00 11 0A 04 0A 11',
  y: '00 00 11 11 0F 01 0E', z: '00 00 1F 02 04 08 1F',

  0: '0E 11 13 15 19 11 0E', 1: '04 0C 04 04 04 04 0E',
  2: '0E 11 01 02 04 08 1F', 3: '1F 02 04 02 01 11 0E',
  4: '02 06 0A 12 1F 02 02', 5: '1F 10 1E 01 01 11 0E',
  6: '06 08 10 1E 11 11 0E', 7: '1F 01 02 04 08 08 08',
  8: '0E 11 11 0E 11 11 0E', 9: '0E 11 11 0F 01 02 0C',

  ' ': '00 00 00 00 00 00 00', '.': '00 00 00 00 00 0C 0C',
  ',': '00 00 00 00 0C 04 08', ':': '00 0C 0C 00 0C 0C 00',
  "'": '04 04 08 00 00 00 00', '!': '04 04 04 04 04 00 04',
  '?': '0E 11 01 02 04 00 04', '/': '01 01 02 04 08 10 10',
  '-': '00 00 00 1F 00 00 00', '%': '11 12 04 04 08 09 11',
  '&': '0C 12 14 08 15 12 0D', '+': '00 04 04 1F 04 04 00',
  '(': '02 04 08 08 08 04 02', ')': '08 04 02 02 02 04 08',
};

function glyph(ch) {
  const g = FONT[ch];
  if (!g) return FONT[' '];
  const rows = g.split(' ').map((v) => parseInt(v, 16));
  if (rows.length !== 7) throw new Error(`bad glyph for ${JSON.stringify(ch)}`);
  return rows;
}

const GLYPHS = new Map();
for (const key of Object.keys(FONT)) GLYPHS.set(key, glyph(key));

const CHAR_ADV = 6; // 5 px glyph + 1 px letter space

function textWidth(text, scale) {
  if (!text.length) return 0;
  return (text.length * CHAR_ADV - 1) * scale;
}

function drawText(fb, x, y, text, color, scale) {
  let cursor = x;
  for (const ch of text) {
    const rows = GLYPHS.get(ch) || GLYPHS.get(' ');
    for (let r = 0; r < 7; r++) {
      const bits = rows[r];
      for (let c = 0; c < 5; c++) {
        if (bits & (1 << (4 - c))) {
          fb.fillRect(cursor + c * scale, y + r * scale, scale, scale, color);
        }
      }
    }
    cursor += CHAR_ADV * scale;
  }
  return cursor - x - scale;
}

function drawTextBold(fb, x, y, text, color, scale) {
  // Fake a bolder cut by overprinting one pixel to the right.
  drawText(fb, x, y, text, color, scale);
  drawText(fb, x + Math.max(1, Math.round(scale / 3)), y, text, color, scale);
}

function drawTextCentered(fb, cx, y, text, color, scale, bold) {
  const w = textWidth(text, scale);
  const x = Math.round(cx - w / 2);
  if (bold) drawTextBold(fb, x, y, text, color, scale);
  else drawText(fb, x, y, text, color, scale);
}

function wrapText(text, maxWidth, scale) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? line + ' ' + word : word;
    if (textWidth(candidate, scale) <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// ---------------------------------------------------------------------------
// PNG encoder (color type 2, 8-bit, filter 0)
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(fb) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(fb.w, 0);
  ihdr.writeUInt32BE(fb.h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = fb.w * 3;
  const raw = Buffer.alloc((stride + 1) * fb.h);
  for (let y = 0; y < fb.h; y++) {
    const dst = y * (stride + 1);
    raw[dst] = 0; // filter type 0
    raw.set(fb.data.subarray(y * stride, y * stride + stride), dst + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------
const STORIES = [
  {
    headline: 'US HALTS IRAN BLOCKADE RUNNER',
    sub: 'Pacific Archer disabled in Gulf of Oman; 6 ships stopped, 158 redirected, crews safe',
  },
  {
    headline: 'KUWAIT SUMMONS IRAN ENVOY',
    sub: "Drone killed two Italians at military site; Guterres warns of 'devastating consequences'",
  },
  {
    headline: "TRUMP: VICTORY 'WHEN I WANT IT'",
    sub: "US president gives Iran's regime 'a chance to be smart'",
  },
  {
    headline: 'SAUDIS DOWN 6 MISSILES',
    sub: 'Houthis claim Riyadh airport, Jazan refinery hits; 5 ballistic, 1 cruise intercepted',
  },
  {
    headline: 'RUSSIAN DRONES KILL 10',
    sub: '7 die in Nizhyn, Ukraine; Russia says it downed near-record 1,246 drones',
  },
  {
    headline: 'SHIP SEIZED OFF YEMEN',
    sub: 'Armed men take cargo ship in Gulf of Aden, then abandon it; no claim',
  },
  {
    headline: 'HUNGER TO WORSEN IN 16 STATES',
    sub: 'UN food agencies name Sudan and Yemen among five at gravest risk',
  },
];

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
const M = 48; // outer margin
const CONTENT_W = W - M * 2;
const COL_GAP = 48;
const COL_W = (CONTENT_W - COL_GAP) / 2;
const HEAD_SCALE = 3;
const SUB_SCALE = 2;
const HEAD_ADV = 10 * HEAD_SCALE;
const SUB_ADV = 10 * SUB_SCALE;
const HEAD_LINE_H = 7 * HEAD_SCALE;
const SUB_LINE_H = 7 * SUB_SCALE;

function blockHeight(lines, adv, lineH) {
  return (lines.length - 1) * adv + lineH;
}

function drawColumn(fb, x, top, bottom, stories) {
  const blocks = stories.map((story) => {
    const headLines = wrapText(story.headline, COL_W, HEAD_SCALE);
    const subLines = wrapText(story.sub, COL_W, SUB_SCALE);
    return {
      headLines,
      subLines,
      height:
        blockHeight(headLines, HEAD_ADV, HEAD_LINE_H) +
        12 +
        blockHeight(subLines, SUB_ADV, SUB_LINE_H),
    };
  });

  const used = blocks.reduce((sum, b) => sum + b.height, 0);
  const gap = (bottom - top - used) / (blocks.length - 1);

  let y = top;
  blocks.forEach((block, index) => {
    for (const [i, line] of block.headLines.entries()) {
      drawTextBold(fb, x, y + i * HEAD_ADV, line, INK, HEAD_SCALE);
    }
    y += blockHeight(block.headLines, HEAD_ADV, HEAD_LINE_H) + 12;

    for (const [i, line] of block.subLines.entries()) {
      drawText(fb, x, y + i * SUB_ADV, line, SUBINK, SUB_SCALE);
    }
    y += blockHeight(block.subLines, SUB_ADV, SUB_LINE_H);

    if (index < blocks.length - 1) {
      const mid = Math.round(y + gap / 2);
      fb.fillRect(x, mid, COL_W, 1, RULE);
      y += gap;
    }
  });
}

// ---------------------------------------------------------------------------
// World map (equirectangular, rough continental blobs)
// ---------------------------------------------------------------------------
const MAP = { x0: M, y0: 754, w: CONTENT_W, h: 142 };

function project(lon, lat) {
  return [
    MAP.x0 + ((lon + 180) / 360) * MAP.w,
    MAP.y0 + ((90 - lat) / 180) * MAP.h,
  ];
}

const LAND_BLOBS = [
  // North America
    [-150, 64, 13, 6],
  [-120, 50, 20, 12],
  [-100, 60, 27, 12],
  [-89, 40, 16, 12],
  [-78, 42, 6, 10],
  // Greenland
  [-42, 73, 11, 7],
  // Central and South America
  [-88, 15, 8, 5],
  [-70, 0, 9, 10],
  [-62, -18, 10, 16],
  [-68, -38, 6, 12],
  // Europe
  [8, 50, 16, 9],
  [28, 53, 14, 9],
  // Africa
  [16, 10, 16, 14],
  [22, -8, 12, 14],
  [30, -25, 10, 12],
  // Asia
  [60, 55, 24, 14],
  [85, 55, 28, 14],
  [110, 55, 22, 12],
  [75, 30, 14, 12],
  [95, 25, 14, 10],
  [115, 15, 10, 8],
  [135, 40, 8, 10],
  // Australia
  [134, -25, 14, 9],
  [146, -30, 6, 6],
  // New Zealand
  [174, -42, 4, 4],
];

const MARKERS = [
  { lon: 47.5, lat: 29.5, label: 'KUWAIT' },
  { lon: 58.5, lat: 24.5, label: 'GULF OF OMAN' },
  { lon: 46.7, lat: 24.7, label: 'RIYADH' },
  { lon: 48.0, lat: 12.5, label: 'GULF OF ADEN' },
  { lon: 32.0, lat: 51.0, label: 'NIZHYN' },
];

function drawMap(fb) {
  fb.fillRect(MAP.x0, MAP.y0, MAP.w, MAP.h, [238, 232, 218]);
  fb.strokeRect(MAP.x0, MAP.y0, MAP.w, MAP.h, FAINT);

  // Faint graticule
  for (let lon = -120; lon <= 120; lon += 60) {
    const [gx] = project(lon, 0);
    fb.fillRect(Math.round(gx), MAP.y0 + 2, 1, MAP.h - 4, [226, 219, 203]);
  }
  for (let lat = -45; lat <= 45; lat += 45) {
    const [, gy] = project(0, lat);
    fb.fillRect(MAP.x0 + 2, Math.round(gy), MAP.w - 4, 1, [226, 219, 203]);
  }

  // Landmass blobs, merged into rough continental silhouettes.
  for (const [lon, lat, rlon, rlat] of LAND_BLOBS) {
    const [cx, cy] = project(lon, lat);
    const rx = (rlon / 360) * MAP.w;
    const ry = (rlat / 180) * MAP.h;
    fb.fillEllipse(cx, cy, rx, ry, LAND);
  }

  // A second, slightly lighter inner pass gives the land some body.
  for (const [lon, lat, rlon, rlat] of LAND_BLOBS) {
    const [cx, cy] = project(lon, lat);
    const rx = (rlon / 360) * MAP.w;
    const ry = (rlat / 180) * MAP.h;
    fb.fillEllipse(cx, cy - 1, rx * 0.72, ry * 0.68, [222, 214, 196]);
  }

  for (const marker of MARKERS) {
    const [mx, my] = project(marker.lon, marker.lat);
    fb.fillCircle(mx, my, 7, PAPER);
    fb.fillCircle(mx, my, 5, RED);
    fb.fillCircle(mx, my, 2, [116, 16, 22]);
  }
}

function drawLegend(fb, y) {
  const items = MARKERS.map((m) => m.label);
  const scale = 2;
  const swatch = 10;
  const swatchGap = 8;
  const itemGap = 34;
  const widths = items.map((t) => swatch + swatchGap + textWidth(t, scale));
  const total = widths.reduce((a, b) => a + b, 0) + itemGap * (items.length - 1);
  let x = Math.round(M + (CONTENT_W - total) / 2);

  items.forEach((label, i) => {
    fb.fillRect(x, y + 3, swatch, swatch, RED);
    drawText(fb, x + swatch + swatchGap, y, label, SUBINK, scale);
    x += widths[i] + itemGap;
  });
}

// ---------------------------------------------------------------------------
// Compose
// ---------------------------------------------------------------------------
function compose() {
  const fb = new Framebuffer(W, H);
  fb.fill(PAPER);

  // Top hairline
  fb.fillRect(M, 46, CONTENT_W, 1, RULE);

  // Masthead
  drawTextCentered(fb, W / 2, 58, 'THE DAILY LEDGER', INK, 9, true);

  // Thick and thin rules under the masthead
  fb.fillRect(M, 132, CONTENT_W, 3, RULE);
  fb.fillRect(M, 138, CONTENT_W, 1, RULE);

  // Edition line
  const edition = 'World News in Brief - Saturday 28 November 2026';
  drawTextCentered(fb, W / 2 - 36, 146, edition, SUBINK, 2);
  const issue = 'No. 0332';
  drawText(fb, M + CONTENT_W - textWidth(issue, 2), 146, issue, SUBINK, 2);

  fb.fillRect(M, 172, CONTENT_W, 1, RULE);

  // Stories
  const storiesTop = 196;
  const storiesBottom = 716;
  drawColumn(fb, M, storiesTop, storiesBottom, STORIES.slice(0, 4));
  drawColumn(fb, M + COL_W + COL_GAP, storiesTop, storiesBottom, STORIES.slice(4));

  // Map section
  fb.fillRect(M, 728, CONTENT_W, 1, RULE);
  drawText(fb, M, 736, 'DATELINE - WHERE THE STORIES ARE', SUBINK, 2);

  drawMap(fb);
  drawLegend(fb, 906);

  // Footer
  fb.fillRect(M, 940, CONTENT_W, 1, RULE);
  const footer = 'Compiled 28 Nov 2026 - free entry - make.fun news picture';
  drawTextCentered(fb, W / 2, 950, footer, SUBINK, 2);

  return fb;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'entry.png');
const png = encodePNG(compose());
fs.writeFileSync(outPath, png);
console.log(`wrote ${outPath} (${png.length} bytes, ${W}x${H})`);
