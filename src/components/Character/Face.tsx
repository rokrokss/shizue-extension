import RabbitIcon from '@/assets/icons/selection/rabbit.svg?react';
import { evenScale } from '@/components/Character/evenScale';

// The floating button's figures as marks: the face alone, from the front, in the colors of the shaded
// figures (assets/character) and lit from the upper left as they are. A letter is a color: b the
// outline where the light falls and a in the shade, h, w, s and t the fur from light to dark, f the
// eyes; the others are the animal's own. The rabbit, last, is the logo, a square narrower than the others.
interface FaceDrawing {
  colors: Record<string, string>;
  rows: string[];
}

const FACES = {
  bear: {
    colors: {
      a: '#6a4030',
      b: '#a87350',
      h: '#f8ddb8',
      w: '#ecc89c',
      s: '#d9ab7c',
      t: '#bd8a5f',
      c: '#fff6e4',
      d: '#f0dcbc',
      f: '#4e2d22',
    },
    rows: [
      '.bbb......bba.',
      'bcccbbbbbbccda',
      'bcchhhhwwwwcda',
      '.bhhhwwwwwwwa.',
      'bhhhwwwwwwwwsa',
      'bhhwfwwwwfwwsa',
      'bhwwfwwwwfwssa',
      'bwwwwccccwwssa',
      'bwwwccffccwssa',
      'bswwccccccssta',
      '.bssscccdstta.',
      '..aaaaaaaaaa..',
    ],
  },
  raccoon: {
    colors: {
      a: '#3f3a56',
      b: '#757185',
      h: '#e2dfe6',
      w: '#cdc9da',
      s: '#b7b3c5',
      c: '#ffffff',
      d: '#dcd8ea',
      k: '#6d6890',
      j: '#57527a',
      g: '#8d88ae',
      e: '#ffffff',
      f: '#2c2840',
    },
    rows: [
      '.bb........ba.',
      '.bcbb....bbca.',
      '.bccbbbbbbcda.',
      'bhhhhwkkwwwwsa',
      'bhcccwkkwcccsa',
      'bgkkkkwwkkkkja',
      'bkkkekwwkekkja',
      'bkkkekcckekjja',
      'bcckkkcckkjdda',
      'bcccccffcccdda',
      '.bccccccccdda.',
      '..aaaaaaaaaa..',
    ],
  },
  puppy: {
    colors: {
      a: '#7a4e36',
      b: '#9f806e',
      h: '#fffcf6',
      w: '#fff6e8',
      s: '#f1dfcd',
      t: '#dcc1aa',
      o: '#dcaa7c',
      g: '#bd8659',
      f: '#3a2a24',
    },
    rows: [
      '..bbbbbbbbbb..',
      '.booahhwwaooa.',
      'boooahwwwaooga',
      'boogahwwwaooga',
      'bogahwwwooaoga',
      'bgawfwwwofoaga',
      '.bwwfwwwofosa.',
      '.bwwwwffwwwsa.',
      '.bwwwwwwwwssa.',
      '.bswwwwwwssta.',
      '..bsssssstta..',
      '...aaaaaaaa...',
    ],
  },
  cat: {
    colors: {
      a: '#9a5f34',
      b: '#b68c6d',
      h: '#fce7b0',
      w: '#f9d77e',
      s: '#efbf62',
      t: '#d99f4c',
      o: '#eaa94f',
      p: '#f3a8a0',
      f: '#6b3f22',
    },
    rows: [
      '.bb........ba.',
      '.bpb......bpa.',
      '.bppbbbbbbppa.',
      'bhhhowoowowwsa',
      'bhhwwwoowwwwsa',
      'bhwwfwwwwfwwsa',
      'bhwwfwwwwfwssa',
      'boowwwppwwwooa',
      'bwwwwwwwwwwssa',
      'boowwwwwwssooa',
      '.bsssssssstta.',
      '..aaaaaaaaaa..',
    ],
  },
  frog: {
    colors: {
      a: '#3e6b4c',
      b: '#74947e',
      h: '#cdeac2',
      w: '#a8dc9c',
      s: '#9bca95',
      t: '#8eb88d',
      c: '#f2fad8',
      d: '#d8eab4',
      p: '#f3b8b0',
      f: '#2f3a3a',
    },
    rows: [
      '..bbb....bba..',
      '.bhhhb..bhwwa.',
      '.bhfhhbbwwfwa.',
      '.bhfhhhwwwfwa.',
      'bhhhhhhwwwwwsa',
      'bhhhhhwwwwwwsa',
      'bhppwfwwfwppsa',
      'bhwwwwffwwwwsa',
      'bwwwwwwwwwwssa',
      'bwwwccccccssta',
      '.bssccccddsta.',
      '..aaaaaaaaaa..',
    ],
  },
  monkey: {
    colors: {
      a: '#5e3f30',
      b: '#8b756a',
      h: '#d0a384',
      w: '#bd8f71',
      s: '#b1896f',
      t: '#a4826e',
      c: '#f9e2cc',
      d: '#e6c3a6',
      p: '#d99a8a',
      f: '#3a2a24',
    },
    rows: [
      '....bbbbbb....',
      '..bbhhhwwwaa..',
      '..bhhhwwwwwa..',
      '.bbhccwwccsaa.',
      'bcbccccccccada',
      'bcbcfccccfcada',
      'bcbcfccccfcada',
      '.bbhccccccsaa.',
      '..bwcppppcsa..',
      '..bwwccddssa..',
      '...bsssstta...',
      '....aaaaaa....',
    ],
  },
  hamster: {
    colors: {
      a: '#8a5a3c',
      b: '#ab8873',
      h: '#f7d6af',
      w: '#f2b97c',
      s: '#e0ad7a',
      c: '#fffaf2',
      d: '#eddccb',
      p: '#f3b0a8',
      f: '#3a2a24',
    },
    rows: [
      '.bbb......bba.',
      '.bppbbbbbbppa.',
      '.bphhhccwwwpa.',
      'bhhhhhccwwwwsa',
      'bhhhhccccwwwsa',
      'bhwwfccccfwwsa',
      'bhwcfccccfcwsa',
      'bwccccppccccsa',
      'bcppccccccppda',
      'bccccccccccdda',
      '.bcccccccddda.',
      '..aaaaaaaaaa..',
    ],
  },
  squirrel: {
    colors: {
      a: '#1b3f94',
      b: '#4f70c4',
      w: '#ffffff',
      s: '#dbe5fb',
      t: '#b3c4ee',
      c: '#c6e4f8',
      d: '#a9d4f2',
      e: '#86bbe6',
      u: '#6fa9dc',
      p: '#e8b5ac',
      f: '#1b3f94',
    },
    rows: [
      '.b..........a.',
      '.bb........ba.',
      '.bcb......bda.',
      '.bcdbbbbbbdea.',
      'bwwwwwuuwwwwsa',
      'bwwwwwuuwwwwsa',
      'bwwwfwwwwfwwsa',
      'bwwwfwwwwfwssa',
      'bwppwwuuwwppsa',
      'bwwwwwwwwsssta',
      '.bsssssssstta.',
      '..aaaaaaaaaa..',
    ],
  },
  penguin: {
    colors: {
      a: '#2c2f4a',
      b: '#67697d',
      h: '#858bb0',
      w: '#5b6085',
      s: '#4c5077',
      t: '#3f4368',
      c: '#ffffff',
      d: '#dfe0ee',
      o: '#f2b24b',
      g: '#d18d2e',
      p: '#f3b8b0',
      f: '#1f2233',
    },
    rows: [
      '....bbbbbb....',
      '..bbhhhwwwaa..',
      '.bhhhhwwwwwsa.',
      'bhhcccwwcccwsa',
      'bhccccccccccsa',
      'bhccfccccfccsa',
      'bhccfccccfcdsa',
      'bhcccooooccdsa',
      'bwppccggccppsa',
      'bswccccccddsta',
      '.bssccccddsta.',
      '..aaaaaaaaaa..',
    ],
  },
  panda: {
    colors: {
      a: '#26262e',
      b: '#5c5c6e',
      h: '#ffffff',
      w: '#fbfbf6',
      s: '#dedee6',
      t: '#c3c3d0',
      g: '#7e7e98',
      k: '#5f5f76',
      j: '#4a4a5e',
      p: '#f3b8b0',
      f: '#1b1b22',
    },
    rows: [
      '.bbb......bba.',
      'bgkkbbbbbbkkja',
      'bkkhhhhwwwwkja',
      '.bhhhhwwwwwwa.',
      'bhhkkwwwwkkwsa',
      'bhkkfwwwwfkksa',
      'bhkkfwwwwfkksa',
      'bwkkwwffwwkksa',
      'bppwwwwwwwwppa',
      'bwwwwwwwwsssta',
      '.bsssssssstta.',
      '..aaaaaaaaaa..',
    ],
  },
  fox: {
    colors: {
      a: '#7a3a22',
      b: '#a85c38',
      h: '#f7c79c',
      w: '#f2a05a',
      s: '#dd8746',
      c: '#fff9ee',
      d: '#f0dcc8',
      k: '#b8603a',
      j: '#964a2c',
      f: '#3a2a24',
    },
    rows: [
      '.b..........a.',
      '.bb........ba.',
      '.bkb......bka.',
      '.bkkbbbbbbkja.',
      'bhhhhhwwwwwwsa',
      'bhwwfwwwwfwwsa',
      'bhwwfwwwwfwssa',
      'bcccwwwwwwcdda',
      'bccccwwwwccdda',
      '.bccccffccdda.',
      '..bbccccddaa..',
      '....aaaaaa....',
    ],
  },
  duck: {
    colors: {
      a: '#5d5466',
      b: '#93899e',
      h: '#ffffff',
      w: '#fefef9',
      s: '#e4e3ee',
      t: '#cbc9dc',
      o: '#f2a23f',
      g: '#d4822a',
      p: '#f3b8b0',
      f: '#1f2233',
    },
    rows: [
      '....bbbbbb....',
      '..bbhhhhwwaa..',
      '.bhhhhhwwwwsa.',
      'bhhhhwwwwwwwsa',
      'bhhwwwwwwwwwsa',
      'bhwwfwwwwfwwsa',
      'bhwwfwwwwfwssa',
      'bwppwoooowppsa',
      'bwwwoooooowssa',
      'bwwwggggggssta',
      '.bsssssssstta.',
      '..aaaaaaaaaa..',
    ],
  },
  pig: {
    colors: {
      a: '#8a4a5a',
      b: '#b87383',
      h: '#fcdfdf',
      w: '#f9c9cf',
      s: '#eeb0ba',
      t: '#da93a1',
      n: '#f2a3b2',
      g: '#dc8698',
      p: '#f09daf',
      q: '#e08a9d',
      f: '#4a2c38',
    },
    rows: [
      '.bbb......bba.',
      'bpppbbbbbbppqa',
      'bpphhhhwwwwpqa',
      'bphhhhwwwwwwqa',
      'bhhhwwwwwwwwsa',
      'bhwwfwwwwfwwsa',
      'bhwwfwwwwfwssa',
      'bwwwnnnnnnwssa',
      'bwwnnfnnfngssa',
      'bwwnnnnnngssta',
      '.bssggggggtta.',
      '..aaaaaaaaaa..',
    ],
  },
  sheep: {
    colors: {
      a: '#5f4a66',
      b: '#95809f',
      h: '#ffffff',
      w: '#fdf8ea',
      s: '#ebe0da',
      q: '#fbe3d5',
      r: '#eac2b4',
      k: '#f3a8a8',
      e: '#e9b4a8',
      f: '#2f2630',
    },
    rows: [
      '...bb.bb.ba...',
      '.bbhhbhhbwwaa.',
      'bhhhhhhhwwwwsa',
      'bhhhhhhwwwwwsa',
      '.bhhqqqqqqwsa.',
      '.bhqfqqqqfqsa.',
      'beeqfqqqqfqera',
      '.bbkkqeeqkkaa.',
      '.bhqqqqqqqrsa.',
      'bhwwqqqqrrwssa',
      '.bbwwbwsbssaa.',
      '...aa.aa.aa...',
    ],
  },
  owl: {
    colors: {
      a: '#5a4032',
      b: '#88756b',
      h: '#d6ba9e',
      w: '#b98a5e',
      s: '#ad8561',
      t: '#a18065',
      c: '#fbf0da',
      d: '#e2cda8',
      v: '#cfa97e',
      o: '#f2a23f',
      p: '#f3b8b0',
      f: '#2f2420',
    },
    rows: [
      '.bb........ba.',
      '.bhbb....bbwa.',
      'bhhhhbbbbwwwsa',
      'bhccccwwccccsa',
      'bcccccwwccccda',
      'bcccfcwwcfccda',
      'bcccfcoocfccda',
      'bcppccooccppda',
      'bwccccwwcccdsa',
      'bwvwwvwwvwwvsa',
      '.bssvssssvtta.',
      '..aaaaaaaaaa..',
    ],
  },
} satisfies Record<string, FaceDrawing>;

const WIDTH = 14;
const HEIGHT = 12;
const RABBIT_SIZE = 13;

// The figures' own order (CharacterPickToggle), so that one index is the same animal in both.
const ORDER = [...(Object.keys(FACES) as (keyof typeof FACES)[]), 'rabbit' as const];

const Face = ({ index, scale }: { index: number; scale: number }) => {
  const name = ORDER[index % ORDER.length];
  if (name === 'rabbit') {
    const size = RABBIT_SIZE * evenScale(scale);
    return <RabbitIcon aria-hidden width={size} height={size} overflow="visible" />;
  }

  const { colors, rows }: FaceDrawing = FACES[name];
  const square = evenScale(scale);

  return (
    // At a fraction of a pixel the squares move to whole ones, past the box's edge, which would cut them.
    <svg
      aria-hidden
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={WIDTH * square}
      height={HEIGHT * square}
      shapeRendering="crispEdges"
      overflow="visible"
    >
      {rows.flatMap((row, y) =>
        [...row].map(
          (letter, x) =>
            letter !== '.' && (
              <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={colors[letter]} />
            )
        )
      )}
    </svg>
  );
};

export default Face;
