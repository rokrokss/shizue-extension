import Animal, { type AnimalName } from '@/components/Character/Animal';

// The figures in the selection toolbar's cards. The floating button shows the same hour's as a face (Face).
const FIGURES: AnimalName[] = [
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

export const characterCountChat = FIGURES.length;

const CharacterPickToggle = ({ index, scale }: { index: number; scale: number }) => (
  <Animal name={FIGURES[index % characterCountChat]} scale={scale} />
);

export default CharacterPickToggle;
