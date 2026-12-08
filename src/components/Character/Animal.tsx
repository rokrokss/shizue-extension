import bear from '@/assets/character/bear.png';
import cat from '@/assets/character/cat.png';
import duck from '@/assets/character/duck.png';
import fox from '@/assets/character/fox.png';
import frog from '@/assets/character/frog.png';
import hamster from '@/assets/character/hamster.png';
import monkey from '@/assets/character/monkey.png';
import owl from '@/assets/character/owl.png';
import panda from '@/assets/character/panda.png';
import penguin from '@/assets/character/penguin.png';
import pig from '@/assets/character/pig.png';
import puppy from '@/assets/character/puppy.png';
import raccoon from '@/assets/character/raccoon.png';
import sheep from '@/assets/character/sheep.png';
import squirrel from '@/assets/character/squirrel.png';
import standing from '@/assets/character/standing.png';
import walking from '@/assets/character/walking_forward.png';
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

const Animal = ({
  name,
  scale: askedScale,
  larger = false,
}: {
  name: AnimalName;
  scale: number;
  // Half as large again, for a figure drawn smaller than the others beside it.
  larger?: boolean;
}) => {
  const [frame, setFrame] = useState(0);
  const even = evenScale(askedScale);
  const pixels = Math.round(even * window.devicePixelRatio);
  // From one pixel a square, the next whole size is twice as large, so there the edges are blended instead.
  const blended = larger && pixels === 1;
  const scale = !larger ? even : blended ? even * 1.5 : (even * Math.floor(pixels * 1.5)) / pixels;
  const animal: Sheet = ANIMALS[name];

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
        width: `${blended ? Math.ceil(animal.width * scale) : animal.width * scale}px`,
        height: `${blended ? Math.ceil(animal.height * scale) : animal.height * scale}px`,
        backgroundImage: `url(${animal.image})`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: `${x * scale}px 0px`,
        backgroundSize: `auto ${animal.height * scale}px`,
        imageRendering: blended ? 'auto' : 'pixelated',
      }}
    />
  );
};

export default Animal;
