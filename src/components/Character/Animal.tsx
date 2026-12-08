import bear from '@/assets/character/bear.png';
import bearLarge from '@/assets/character/bear_large.png';
import cat from '@/assets/character/cat.png';
import catLarge from '@/assets/character/cat_large.png';
import duck from '@/assets/character/duck.png';
import duckLarge from '@/assets/character/duck_large.png';
import fox from '@/assets/character/fox.png';
import foxLarge from '@/assets/character/fox_large.png';
import frog from '@/assets/character/frog.png';
import frogLarge from '@/assets/character/frog_large.png';
import hamster from '@/assets/character/hamster.png';
import hamsterLarge from '@/assets/character/hamster_large.png';
import monkey from '@/assets/character/monkey.png';
import monkeyLarge from '@/assets/character/monkey_large.png';
import owl from '@/assets/character/owl.png';
import owlLarge from '@/assets/character/owl_large.png';
import panda from '@/assets/character/panda.png';
import pandaLarge from '@/assets/character/panda_large.png';
import penguin from '@/assets/character/penguin.png';
import penguinLarge from '@/assets/character/penguin_large.png';
import pig from '@/assets/character/pig.png';
import pigLarge from '@/assets/character/pig_large.png';
import puppy from '@/assets/character/puppy.png';
import puppyLarge from '@/assets/character/puppy_large.png';
import raccoon from '@/assets/character/raccoon.png';
import raccoonLarge from '@/assets/character/raccoon_large.png';
import sheep from '@/assets/character/sheep.png';
import sheepLarge from '@/assets/character/sheep_large.png';
import squirrel from '@/assets/character/squirrel.png';
import squirrelLarge from '@/assets/character/squirrel_large.png';
import standing from '@/assets/character/standing.png';
import standingLarge from '@/assets/character/standing_large.png';
import walking from '@/assets/character/walking_forward.png';
import walkingLarge from '@/assets/character/walking_forward_large.png';
import { evenScale } from '@/components/Character/evenScale';
import { useEffect, useState } from 'react';

// The rabbit, standing and walking, and the animals, each doing something of its day, as the Shizue
// app has them (its tools/animal_figures.py writes the strips): frames side by side with no gap. The
// same strip shows in light and dark mode.
export const ANIMALS = {
  standing: { image: standing, width: 17, height: 22, frames: 8, every: 110 },
  walking: { image: walking, width: 17, height: 22, frames: 8, every: 110 },
  bear: { image: bear, width: 30, height: 22, frames: 8, every: 170 },
  raccoon: { image: raccoon, width: 32, height: 19, frames: 8, every: 130 },
  puppy: { image: puppy, width: 31, height: 22, frames: 8, every: 110 },
  cat: { image: cat, width: 34, height: 19, frames: 8, every: 140 },
  frog: { image: frog, width: 22, height: 18, frames: 8, every: 130 },
  monkey: { image: monkey, width: 27, height: 22, frames: 8, every: 130 },
  hamster: { image: hamster, width: 28, height: 17, frames: 8, every: 150 },
  squirrel: { image: squirrel, width: 27, height: 24, frames: 8, every: 110 },
  penguin: { image: penguin, width: 23, height: 19, frames: 7, every: 250 },
  panda: { image: panda, width: 28, height: 24, frames: 8, every: 140 },
  fox: { image: fox, width: 35, height: 24, frames: 10, every: 120 },
  duck: { image: duck, width: 25, height: 22, frames: 12, every: 150 },
  pig: { image: pig, width: 32, height: 24, frames: 8, every: 170 },
  sheep: { image: sheep, width: 33, height: 22, frames: 8, every: 170 },
  owl: { image: owl, width: 27, height: 21, frames: 12, every: 160 },
};

export type AnimalName = keyof typeof ANIMALS;

interface Sheet {
  image: string;
  width: number;
  height: number;
  frames: number;
  every: number;
}

// Drawn in far fewer squares than the rest, so they looked too small from one message to the next.
export const SMALL: AnimalName[] = ['walking', 'standing', 'frog', 'hamster', 'penguin'];

// The strips a third larger, and the small figures' 7/4 as large, with every line on whole pixels
// (scripts/large-characters.mjs writes them), for a screen where a square is one pixel.
const LARGE = Object.fromEntries(
  Object.entries({
    standing: standingLarge,
    walking: walkingLarge,
    bear: bearLarge,
    raccoon: raccoonLarge,
    puppy: puppyLarge,
    cat: catLarge,
    frog: frogLarge,
    monkey: monkeyLarge,
    hamster: hamsterLarge,
    squirrel: squirrelLarge,
    penguin: penguinLarge,
    panda: pandaLarge,
    fox: foxLarge,
    duck: duckLarge,
    pig: pigLarge,
    sheep: sheepLarge,
    owl: owlLarge,
  }).map(([name, image]) => {
    const sheet = ANIMALS[name as AnimalName];
    const larger = (length: number) =>
      Math.ceil(SMALL.includes(name as AnimalName) ? (length * 7) / 4 : (length * 4) / 3);
    return [name, { ...sheet, image, width: larger(sheet.width), height: larger(sheet.height) }];
  })
) as Record<AnimalName, Sheet>;

const Animal = ({
  name,
  scale: askedScale,
  larger = false,
  large = false,
}: {
  name: AnimalName;
  scale: number;
  // About a third larger, for a figure drawn in fewer squares than the others beside it.
  larger?: boolean;
  // Its strip drawn larger.
  large?: boolean;
}) => {
  const [frame, setFrame] = useState(0);
  const even = evenScale(askedScale);
  const pixels = Math.round(even * window.devicePixelRatio);
  // Its squares grow by whole pixels of the screen only, so they stay sharp and even.
  const scale = larger ? Math.round((pixels * 4) / 3) / window.devicePixelRatio : even;
  const animal: Sheet = (large ? LARGE : ANIMALS)[name];

  const x = -animal.width * frame;

  useEffect(() => {
    const interval = setInterval(() => {
      setFrame((prev) => (prev + 1) % animal.frames);
    }, animal.every);
    return () => {
      clearInterval(interval);
    };
  }, [animal]);

  return (
    <div
      className="sz:shrink-0"
      style={{
        width: `${animal.width * scale}px`,
        height: `${animal.height * scale}px`,
        backgroundImage: `url(${animal.image})`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: `${x * scale}px 0px`,
        backgroundSize: `auto ${animal.height * scale}px`,
        imageRendering: 'pixelated',
      }}
    />
  );
};

export default Animal;
