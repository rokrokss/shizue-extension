import bear from '@/assets/character/bear.png';
import cat from '@/assets/character/cat.png';
import duck from '@/assets/character/duck.png';
import fox from '@/assets/character/fox.png';
import frog from '@/assets/character/frog.png';
import frogLarge from '@/assets/character/frog_large.png';
import hamster from '@/assets/character/hamster.png';
import hamsterLarge from '@/assets/character/hamster_large.png';
import monkey from '@/assets/character/monkey.png';
import owl from '@/assets/character/owl.png';
import panda from '@/assets/character/panda.png';
import penguin from '@/assets/character/penguin.png';
import penguinLarge from '@/assets/character/penguin_large.png';
import pig from '@/assets/character/pig.png';
import puppy from '@/assets/character/puppy.png';
import raccoon from '@/assets/character/raccoon.png';
import sheep from '@/assets/character/sheep.png';
import squirrel from '@/assets/character/squirrel.png';
import standing from '@/assets/character/standing.png';
import standingLarge from '@/assets/character/standing_large.png';
import walking from '@/assets/character/walking_forward.png';
import walkingLarge from '@/assets/character/walking_large.png';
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

// The small figures' strips drawn again a third larger, for a screen where a square is one pixel.
const LARGE: Partial<Record<AnimalName, Sheet>> = {
  standing: { image: standingLarge, width: 22, height: 29, frames: 8, every: 110 },
  walking: { image: walkingLarge, width: 22, height: 29, frames: 8, every: 110 },
  frog: { image: frogLarge, width: 27, height: 23, frames: 8, every: 130 },
  hamster: { image: hamsterLarge, width: 33, height: 22, frames: 8, every: 150 },
  penguin: { image: penguinLarge, width: 30, height: 25, frames: 7, every: 250 },
};

const Animal = ({
  name,
  scale: askedScale,
  larger = false,
}: {
  name: AnimalName;
  scale: number;
  // About a third larger, for a figure drawn in fewer squares than the others beside it.
  larger?: boolean;
}) => {
  const [frame, setFrame] = useState(0);
  const even = evenScale(askedScale);
  const pixels = Math.round(even * window.devicePixelRatio);
  // Its squares grow by whole pixels of the screen only, so they stay sharp and even. From one
  // pixel the next size is twice as large, so there the larger drawing takes its place.
  const scale = larger ? Math.round((pixels * 4) / 3) / window.devicePixelRatio : even;
  const animal: Sheet = (larger && pixels === 1 && LARGE[name]) || ANIMALS[name];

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
