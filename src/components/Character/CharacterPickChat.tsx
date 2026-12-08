import Animal, { SMALL, type AnimalName } from '@/components/Character/Animal';
import { evenScale } from '@/components/Character/evenScale';

// The figures a message is drawn beside, in the Shizue app's order (the walking rabbit, the
// animals, the standing rabbit), so that a message has the same figure in both.
const FIGURES: AnimalName[] = [
  'walking',
  'bear',
  'raccoon',
  'puppy',
  'cat',
  'frog',
  'monkey',
  'hamster',
  'squirrel',
  'penguin',
  'panda',
  'fox',
  'duck',
  'pig',
  'sheep',
  'owl',
  'standing',
];

export const characterCount = FIGURES.length;

// A square takes 4/3 px, as in the app.
const CharacterPickChat = ({ index }: { index: number }) => {
  const name = FIGURES[index % characterCount];
  const ratio = window.devicePixelRatio;
  // Where that comes to one pixel of the screen the figures looked small, and at the next whole size,
  // two, too large. There they show strips drawn for a size between.
  if (Math.round(evenScale(4 / 3) * ratio) === 1) {
    return <Animal name={name} scale={1 / ratio} large />;
  }
  return <Animal name={name} scale={4 / 3} larger={SMALL.includes(name)} />;
};

export default CharacterPickChat;
