// Writes the `_large` strips of src/assets/character: each strip Animal.tsx imports as
// `<name>_large.png`, drawn half as large again from `<name>.png`, for a screen where a square of
// a figure is one pixel. Run it again when a strip changes: node scripts/large-characters.mjs
//
// Two squares take three pixels, and nothing is blended but one row: every line stays on whole
// pixels, the outline is one pixel with half its color mixed into the row inside it (a pixel and a
// half, as the outline is to the body), and an eye keeps its weight.
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const ROOT = process.argv[2] ?? new URL('..', import.meta.url).pathname;
const OUT = process.argv[3] ?? `${ROOT}/src/assets/character`;
const STRIPS = `${ROOT}/src/assets/character`;

const readPng = (path) => {
  const data = readFileSync(path);
  let width = 0;
  let height = 0;
  const parts = [];
  for (let i = 8; i < data.length;) {
    const length = data.readUInt32BE(i);
    const type = data.toString('latin1', i + 4, i + 8);
    const body = data.subarray(i + 8, i + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 6 || body[12] !== 0)
        throw new Error(`${path}: not 8-bit RGBA`);
    }
    if (type === 'IDAT') parts.push(body);
    i += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * 4;
  const rows = [];
  let before = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = Uint8Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x > 3 ? row[x - 4] : 0;
      const b = before[x];
      const c = x > 3 ? before[x - 4] : 0;
      const p = a + b - c;
      const paeth =
        Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c)
          ? a
          : Math.abs(p - b) <= Math.abs(p - c)
            ? b
            : c;
      row[x] = (row[x] + [0, a, b, (a + b) >> 1, paeth][filter]) & 255;
    }
    rows.push(row);
    before = row;
  }
  return { width, height, rows };
};

const writePng = (path, rows) => {
  const height = rows.length;
  const width = rows[0].length;
  const raw = Buffer.alloc(height * (width * 4 + 1));
  rows.forEach((row, y) =>
    row.forEach((color, x) => raw.writeUInt32BE(color, y * (width * 4 + 1) + 1 + x * 4))
  );
  const chunk = (type, body) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, 'latin1');
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  writeFileSync(
    path,
    Buffer.concat([
      signature,
      chunk('IHDR', head),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ])
  );
};

// A color is its four bytes as one number, so that two compare with ===.
const CLEAR = 0;
const outside = (color) => (color & 255) < 255;
const light = (color) =>
  0.3 * (color >>> 24) + 0.59 * ((color >>> 16) & 255) + 0.11 * ((color >>> 8) & 255);
const mixed = (a, b) => {
  const byte = (shift) => Math.round((((a >>> shift) & 255) + ((b >>> shift) & 255)) / 2) << shift;
  return (byte(24) | byte(16) | byte(8) | 255) >>> 0;
};
// The same color or a shade of it.
const alike = (a, b) =>
  !outside(a) &&
  !outside(b) &&
  [24, 16, 8].reduce(
    (sum, shift) => sum + Math.abs(((a >>> shift) & 255) - ((b >>> shift) & 255)),
    0
  ) <= 100;
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

// One frame, rows of colors, half as large again.
const larger = (frame) => {
  // An even number of squares each way: the room goes to the right and above, off the ground.
  const odd = frame[0].length % 2;
  const squares = [...(frame.length % 2 ? [frame[0].map(() => CLEAR)] : []), ...frame].map(
    (row) => [...row, ...(odd ? [CLEAR] : [])]
  );
  const height = squares.length;
  const width = squares[0].length;
  const at = (x, y) => (x >= 0 && y >= 0 && x < width && y < height ? squares[y][x] : CLEAR);
  const onEdge = (x, y) => !outside(at(x, y)) && SIDES.some(([i, j]) => outside(at(x + i, y + j)));

  // Which of two squares, the second one further along (dx, dy), has the pixel between them.
  const winner = (a, b, dx, dy) => {
    const A = at(...a);
    const B = at(...b);
    if (A === B) return a;
    // The outline is one pixel; the row inside it is tinted below.
    if (onEdge(...a) !== onEdge(...b)) return onEdge(...a) ? b : a;
    // The first has it, so a run of two squares is three pixels wherever it lies. A dark line one
    // square wide would then be one pixel here and two there, so it is one. An eye or a nostril,
    // dark and no longer than three squares, is two, or it would thin to a slit.
    const [dark, pale, past] =
      light(A) < light(B) ? [a, b, [a[0] - dx, a[1] - dy]] : [b, a, [b[0] + dx, b[1] + dy]];
    if (light(at(...dark)) > light(at(...pale)) - 40 || alike(at(...past), at(...dark))) return a;
    let long = 1;
    for (const way of [1, -1])
      for (let i = 1; at(dark[0] + dy * i * way, dark[1] + dx * i * way) === at(...dark); i++)
        long++;
    return long <= 3 ? dark : pale;
  };

  const W = (width * 3) / 2;
  const H = (height * 3) / 2;
  const over = (n) =>
    n % 3 === 0
      ? [(n / 3) * 2]
      : n % 3 === 2
        ? [((n - 2) / 3) * 2 + 1]
        : [((n - 1) / 3) * 2, ((n - 1) / 3) * 2 + 1];
  const pixels = [];
  const from = [];
  for (let Y = 0; Y < H; Y++) {
    pixels.push([]);
    from.push([]);
    for (let X = 0; X < W; X++) {
      const under = over(Y).flatMap((y) => over(X).map((x) => [x, y]));
      const colors = under.map((square) => at(...square));
      from[Y].push(under);
      if (colors.some(outside)) {
        // The outline ends on a whole pixel. The ground's shadow stays under a foot.
        pixels[Y].push(colors.includes(CLEAR) ? CLEAR : colors.find(outside));
      } else if (under.length === 1) {
        pixels[Y].push(colors[0]);
      } else if (under.length === 2) {
        pixels[Y].push(
          at(...winner(under[0], under[1], under[1][0] - under[0][0], under[1][1] - under[0][1]))
        );
      } else {
        pixels[Y].push(
          at(...winner(winner(under[0], under[1], 1, 0), winner(under[2], under[3], 1, 0), 0, 1))
        );
      }
    }
  }

  const drawn = (X, Y) => (X >= 0 && Y >= 0 && X < W && Y < H ? pixels[Y][X] : CLEAR);
  const edge = pixels.map((row, Y) =>
    row.map((color, X) => !outside(color) && SIDES.some(([i, j]) => outside(drawn(X + i, Y + j))))
  );
  const isEdge = (X, Y) => X >= 0 && Y >= 0 && X < W && Y < H && edge[Y][X];
  // The outline closes in its own color.
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++)
      if (edge[Y][X]) {
        const outline = from[Y][X].filter((square) => onEdge(...square)).map((square) =>
          at(...square)
        );
        if (outline.length) pixels[Y][X] = outline.reduce((a, b) => (light(b) < light(a) ? b : a));
      }
  // The other half of the outline's pixel and a half goes into the row inside it. A part too
  // narrow for two such rows has it on its shaded side only.
  const reach = (X, Y, i, j) => {
    for (let n = 1; n < 9; n++)
      if (isEdge(X + i * n, Y + j * n) || outside(drawn(X + i * n, Y + j * n))) return n;
    return 9;
  };
  return pixels.map((row, Y) =>
    row.map((color, X) => {
      if (outside(color) || edge[Y][X]) return color;
      const narrowX = reach(X, Y, -1, 0) + reach(X, Y, 1, 0) <= 4;
      const narrowY = reach(X, Y, 0, -1) + reach(X, Y, 0, 1) <= 4;
      const lines = SIDES.filter(
        ([i, j]) => isEdge(X + i, Y + j) && !((i ? narrowX : narrowY) && i + j < 0)
      )
        .map(([i, j]) => pixels[Y + j][X + i])
        .filter((line) => light(line) < light(color) - 12);
      return lines.length
        ? mixed(
            color,
            lines.reduce((a, b) => (light(b) < light(a) ? b : a))
          )
        : color;
    })
  );
};

const source = readFileSync(`${ROOT}/src/components/Character/Animal.tsx`, 'utf8');
for (const [, file] of source.matchAll(/'@\/assets\/character\/(\w+)_large\.png'/g)) {
  const [, name] = source.match(
    new RegExp(`import (\\w+) from '@/assets/character/${file}\\.png'`)
  );
  const [, w, h, count] = source
    .match(new RegExp(`image: ${name}, width: (\\d+), height: (\\d+), frames: (\\d+)`))
    .map(Number);
  const strip = readPng(`${STRIPS}/${file}.png`);
  const frames = Array.from({ length: count }, (_, n) =>
    Array.from({ length: h }, (_, y) =>
      Array.from({ length: w }, (_, x) =>
        Buffer.from(strip.rows[y].buffer).readUInt32BE((n * w + x) * 4)
      )
    )
  ).map(larger);
  writePng(
    `${OUT}/${file}_large.png`,
    frames[0].map((_, y) => frames.flatMap((frame) => frame[y]))
  );
  console.log(
    `${file}_large.png: ${count} frames of ${frames[0][0].length} by ${frames[0].length}`
  );
}
