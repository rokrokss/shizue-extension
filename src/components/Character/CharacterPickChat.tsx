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

export const characterCount = FIGURES.length;

// A square takes 4/3 px, as in the app.
const CharacterPickChat = ({ index }: { index: number }) => (
  <Animal name={FIGURES[index % characterCount]} scale={4 / 3} />
);

export default CharacterPickChat;
