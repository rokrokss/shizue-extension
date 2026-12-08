// Writes the `_large` strips of src/assets/character, for a screen where a square of a figure is one
// pixel: each strip Animal.tsx imports as `<name>_large.png` is `<name>.png` a third larger, or, for
// the figures drawn in fewer squares (its SMALL), 7/4 as large, so that they go together. Run it
// again when a strip changes: node scripts/large-characters.mjs
//
// Every square takes one pixel or two, so nothing blurs, and which take two is chosen frame by frame
// where it shows least: in flat parts of the body, so that a small detail (an eye, a nose, a beak)
// keeps its size from frame to frame. The outline has one weight all round.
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
const bytes = (color) => [color >>> 24, (color >>> 16) & 255, (color >>> 8) & 255];
const light = (color) => {
  const [r, g, b] = bytes(color);
  return 0.3 * r + 0.59 * g + 0.11 * b;
};
// How far apart two colors are, 0 to 255.
const apart = (a, b) =>
  bytes(a).reduce((sum, byte, i) => sum + Math.abs(byte - bytes(b)[i]), 0) / 3;
// The first color with a third of the second in it.
const tinted = (a, b) =>
  bytes(a).reduce((color, byte, i) => color * 256 + Math.round((byte * 2 + bytes(b)[i]) / 3), 0) *
    256 +
  255;
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const reader = (grid) => (x, y) => grid[y]?.[x] ?? CLEAR;
const edges = (at) => (x, y) =>
  !outside(at(x, y)) && SIDES.some(([i, j]) => outside(at(x + i, y + j)));
const turned = (grid) => grid[0].map((_, x) => grid.map((row) => row[x]));

// The small details of a frame: patches of one color, at most four squares each way, inside the body.
const details = (frame) => {
  const at = reader(frame);
  const seen = new Set();
  const found = [];
  frame.forEach((row, y) =>
    row.forEach((color, x) => {
      if (outside(color) || seen.has(`${x},${y}`)) return;
      const patch = [[x, y]];
      seen.add(`${x},${y}`);
      const around = [];
      for (const [a, b] of patch)
        for (const [i, j] of SIDES) {
          const next = at(a + i, b + j);
          if (next !== color) around.push(next);
          else if (!seen.has(`${a + i},${b + j}`)) {
            seen.add(`${a + i},${b + j}`);
            patch.push([a + i, b + j]);
          }
        }
      const [xs, ys] = turned(patch);
      const box = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      if (box[1] - box[0] > 3 || box[3] - box[2] > 3 || around.some(outside)) return;
      const contrast = around.reduce((sum, next) => sum + apart(next, color), 0) / around.length;
      if (contrast > 18) found.push({ box, weight: contrast ** 2 / 30, color });
    })
  );
  // What is in the face counts most: from the eyes, the topmost small dark patches, to the mouth.
  const eyes = found.filter(({ box: [a, b, c, d], weight, color }) => {
    const size = `${b - a + 1}x${d - c + 1}`;
    return ['1x2', '2x1', '3x1'].includes(size) && light(color) < 80 && weight > 40;
  });
  const brow = Math.min(...eyes.map(({ box }) => box[2]));
  const face = eyes.filter(({ box }) => box[2] <= brow + 2).map(({ box }) => box);
  const left = Math.min(...face.map((box) => box[0])) - 2;
  const right = Math.max(...face.map((box) => box[1])) + 2;
  for (const detail of found) {
    const [a, b, c, d] = detail.box;
    if (a >= left && b <= right && c >= brow && d <= brow + 6)
      detail.weight = detail.weight ** 2 / 5;
  }
  return found;
};

// A column is odd if it takes two pixels where most take one, or, in a small figure, one where most
// take two. `every` is how many columns there are to an odd one. A detail one to four columns wide
// has this many of them.
const ODD_IN = { 3: [0, 0, 1, 1, 1], 4: [0, 0, 0, 1, 1] };

// What choosing a frame's odd columns has to weigh: the harm each would do, and the details.
const problem = (frame, runs, every) => {
  const at = reader(frame);
  const height = frame.length;
  const columns = frame[0].map((_, x) => x).filter((x) => frame.some((row) => !outside(row[x])));
  const first = columns[0];
  const last = columns.at(-1);
  const cost = frame[0].map((_, x) => {
    let sum = 0;
    for (let y = 0; y < height; y++) {
      const color = at(x, y);
      const [left, right] = [at(x - 1, y), at(x + 1, y)];
      if (outside(color)) continue;
      if (outside(left) || outside(right)) sum += every === 4 ? 12 : 1;
      // A line one square wide.
      else if (color !== left && color !== right)
        sum += Math.min(apart(color, left), apart(color, right)) / 4;
    }
    return sum;
  });
  return { first, last, cost, runs };
};

// The odd columns that do the least harm to the frames together, spread evenly over the figure.
const solve = (problems, every) => {
  const { first, last } = problems[0];
  const size = last - first + 1;
  const total = Math.round(size / every);
  const share = 1 / problems.length;
  // By the number of odd columns so far and which of the last four are odd.
  let states = new Map([['0,0', { count: 0, recent: 0, cost: 0, odd: [] }]]);
  for (let x = first; x <= last; x++) {
    const next = new Map();
    for (const state of states.values())
      for (const bit of [0, 1]) {
        const count = state.count + bit;
        if (count > total) continue;
        const recent = ((state.recent << 1) | bit) & 15;
        let cost = state.cost + 1.5 * (count - ((x - first + 1) * total) / size) ** 2;
        if (bit && state.recent & 1) cost += 6;
        for (const { cost: own, runs } of problems) {
          if (bit) cost += own[x] * share;
          for (const run of runs)
            if (run.to === x) {
              const length = run.to - run.from + 1;
              const odd = [0, 1, 2, 3].filter((i) => i < length && (recent >> i) & 1).length;
              cost += Math.abs(odd - ODD_IN[every][length]) * run.weight * share;
            }
        }
        const key = `${count},${recent}`;
        if (!next.has(key) || next.get(key).cost > cost)
          next.set(key, { count, recent, cost, odd: bit ? [...state.odd, x] : state.odd });
      }
    states = next;
  }
  return [...states.values()]
    .filter((state) => state.count === total)
    .reduce((a, b) => (b.cost < a.cost ? b : a)).odd;
};

// The odd columns of every frame: the same ones in frames where they do no more harm than its own.
const choose = (frames, boxes, every) => {
  const problems = frames.map((frame, n) => problem(frame, boxes[n], every));
  const harm = (own, odd) =>
    odd.reduce((sum, x) => sum + own.cost[x], 0) +
    own.runs.reduce((sum, { from, to, weight }) => {
      const count = odd.filter((x) => x >= from && x <= to).length;
      return sum + Math.abs(count - ODD_IN[every][to - from + 1]) * weight;
    }, 0);
  return problems.map((own) => {
    const same = problems.filter(({ first, last }) => first === own.first && last === own.last);
    const shared = solve(same, every);
    const alone = solve([own], every);
    const odd = harm(own, shared) <= harm(own, alone) + 4 ? shared : alone;
    return { ...own, odd };
  });
};

// The squares the pixels of a figure come from, one way, and how many pixels each takes.
const spread = ({ first, last, odd }, every) => {
  const pixels = [];
  for (let x = first; x <= last; x++)
    pixels.push(...((every === 3) === odd.includes(x) ? [x, x] : [x]));
  return pixels;
};

const enlarged = (frames, small) => {
  const every = small ? 4 : 3;
  const by = (length) => (small ? (length * 7) / 4 : (length * 4) / 3);
  const height = frames[0].length;
  const width = frames[0][0].length;
  const H = Math.ceil(by(height));
  const W = Math.ceil(by(width));
  const found = frames.map(details);
  const across = choose(
    frames,
    found.map((list) => list.map(({ box: [from, to], weight }) => ({ from, to, weight }))),
    every
  );
  const down = choose(
    frames.map(turned),
    found.map((list) => [
      ...list.map(({ box: [, , from, to], weight }) => ({ from, to, weight })),
      // The ground, where the feet are.
      { from: height - 1, to: height - 1, weight: 1000 },
    ]),
    every
  );
  return frames.map((frame, n) => {
    const at = reader(frame);
    const xs = spread(across[n], every);
    const ys = spread(down[n], every);
    const ground = small ? 2 : 1;
    const left = Math.min(Math.round(by(across[n].first)), W - xs.length);
    const below = height - 1 - down[n].last;
    const top = H - ys.length - (below ? ground + Math.round(by(below - 1)) : 0);
    if (top < 0) throw new Error('a frame is too low for its figure');
    const squares = Array.from({ length: H }, (_, Y) =>
      Array.from({ length: W }, (_, X) => [xs[X - left], ys[Y - top]])
    );
    const drawn = squares.map((row) =>
      row.map(([x, y]) =>
        x === undefined || y === undefined || outside(at(x, y)) ? CLEAR : at(x, y)
      )
    );
    const was = drawn.map((row) => [...row]);
    const before = reader(was);
    const isEdge = edges(before);
    const inDetail = ([x, y]) =>
      found[n].some(
        ({ box: [a, b, c, d], color }) => x >= a && x <= b && y >= c && y <= d && at(x, y) === color
      );
    for (let Y = 0; Y < H; Y++)
      for (let X = 0; X < W; X++) {
        const color = was[Y][X];
        if (outside(color) || isEdge(X, Y) || (!small && inDetail(squares[Y][X]))) continue;
        for (const [i, j] of SIDES) {
          // The pixel beyond is the outline's outermost, and this one its second or the next square.
          if (!isEdge(X + i, Y + j) || !outside(before(X + 2 * i, Y + 2 * j))) continue;
          const [x, y] = squares[Y][X];
          const [a, b] = squares[Y + j][X + i];
          const same = a === x && b === y;
          if (small && !same) {
            // Two pixels of outline all round.
            if (light(at(a, b)) < light(color)) drawn[Y][X] = at(a, b);
          } else if (!small && same) {
            // One pixel of outline all round.
            const inner = before(X - i, Y - j);
            if (
              !outside(inner) &&
              !isEdge(X - i, Y - j) &&
              light(inner) > light(color) &&
              !inDetail(squares[Y - j][X - i])
            )
              drawn[Y][X] = inner;
          }
        }
      }
    const result = small ? drawn : lined(drawn, (X, Y) => inDetail(squares[Y][X]));
    // The shadow lies on the ground, the same in every frame, behind the feet.
    const shadow = frame[height - 1].find((color) => color !== CLEAR && outside(color));
    return result.map((row, Y) =>
      row.map((color, X) =>
        color === CLEAR &&
        Y >= H - ground &&
        shadow &&
        at(Math.floor(X / by(1)), height - 1) !== CLEAR
          ? shadow
          : color
      )
    );
  });
};

// The outline is one pixel and a third: the third goes into the row inside it. A part too narrow for
// two such rows has it on its shaded side only.
const lined = (pixels, keep) => {
  const at = reader(pixels);
  const isEdge = edges(at);
  const reach = (X, Y, i, j) => {
    for (let n = 1; n < 9; n++)
      if (isEdge(X + i * n, Y + j * n) || outside(at(X + i * n, Y + j * n))) return n;
    return 9;
  };
  return pixels.map((row, Y) =>
    row.map((color, X) => {
      if (outside(color) || isEdge(X, Y) || keep(X, Y)) return color;
      const narrowX = reach(X, Y, -1, 0) + reach(X, Y, 1, 0) <= 4;
      const narrowY = reach(X, Y, 0, -1) + reach(X, Y, 0, 1) <= 4;
      const lines = SIDES.filter(
        ([i, j]) => isEdge(X + i, Y + j) && !((i ? narrowX : narrowY) && i + j < 0)
      )
        .map(([i, j]) => at(X + i, Y + j))
        .filter((line) => light(line) < light(color) - 12);
      return lines.length
        ? tinted(
            color,
            lines.reduce((a, b) => (light(b) < light(a) ? b : a))
          )
        : color;
    })
  );
};

const source = readFileSync(`${ROOT}/src/components/Character/Animal.tsx`, 'utf8');
const small = source.match(/SMALL: AnimalName\[\] = \[(.*?)\]/s)[1];
for (const [, file] of source.matchAll(/'@\/assets\/character\/(\w+)_large\.png'/g)) {
  const [, name] = source.match(
    new RegExp(`import (\\w+) from '@/assets/character/${file}\\.png'`)
  );
  const [, w, h, count] = source
    .match(new RegExp(`image: ${name}, width: (\\d+), height: (\\d+), frames: (\\d+)`))
    .map(Number);
  const strip = readPng(`${STRIPS}/${file}.png`);
  const frames = enlarged(
    Array.from({ length: count }, (_, n) =>
      Array.from({ length: h }, (_, y) =>
        Array.from({ length: w }, (_, x) =>
          Buffer.from(strip.rows[y].buffer).readUInt32BE((n * w + x) * 4)
        )
      )
    ),
    small.includes(`'${name}'`)
  );
  writePng(
    `${OUT}/${file}_large.png`,
    frames[0].map((_, y) => frames.flatMap((frame) => frame[y]))
  );
  console.log(
    `${file}_large.png: ${count} frames of ${frames[0][0].length} by ${frames[0].length}`
  );
}
