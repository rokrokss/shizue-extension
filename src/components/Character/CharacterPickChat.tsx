import Animal, { type AnimalName } from '@/components/Character/Animal';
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

// Drawn in far fewer squares than the rest, so they looked too small from one message to the next.
const SMALL: AnimalName[] = ['walking', 'standing', 'frog', 'hamster', 'penguin'];

export const characterCount = FIGURES.length;

// A square takes 4/3 px, as in the app.
const CharacterPickChat = ({ index }: { index: number }) => {
  const name = FIGURES[index % characterCount];
  const small = SMALL.includes(name);
  const ratio = window.devicePixelRatio;
  // Where that comes to one pixel of the screen the figures looked small, and the next whole size
  // is twice as large. There the small ones are that, and the rest show strips drawn for the size
  // between, so all are half as large again as they would be.
  if (Math.round(evenScale(4 / 3) * ratio) === 1) {
    return <Animal name={name} scale={(small ? 2 : 1) / ratio} large={!small} />;
  }
  return <Animal name={name} scale={4 / 3} larger={small} />;
};

export default CharacterPickChat;
