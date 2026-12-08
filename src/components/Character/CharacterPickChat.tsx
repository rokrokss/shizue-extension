import Animal, { type AnimalName } from '@/components/Character/Animal';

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
  return <Animal name={name} scale={4 / 3} larger={SMALL.includes(name)} />;
};

export default CharacterPickChat;
