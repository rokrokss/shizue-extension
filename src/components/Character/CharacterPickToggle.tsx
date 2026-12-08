import Animal from '@/components/Character/Animal';
import CharacterStanding from '@/components/Character/CharacterStanding';

interface CharacterPickToggleProps {
  index: number;
  scale: number;
  dark?: boolean;
}

// The figures in the selection toolbar's cards. The floating button shows the same hour's as a face (Face).
export const characterCountChat = 17;

const CharacterPickToggle = ({ index, scale, dark }: CharacterPickToggleProps) => {
  const characters = [
    <Animal key="1" name="bear" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="2" name="raccoon" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="3" name="puppy" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="4" name="cat" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="5" name="frog" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="6" name="monkey" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="7" name="hamster" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="8" name="squirrel" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="9" name="penguin" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="10" name="panda" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="11" name="fox" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="12" name="hedgehog" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="13" name="duck" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="14" name="pig" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="15" name="sheep" scale={scale} marginLeft="0" dark={dark} />,
    <Animal key="16" name="owl" scale={scale} marginLeft="0" dark={dark} />,
    <CharacterStanding key="17" scale={scale} marginLeft="0" dark={dark} />,
  ];

  return characters[index % characters.length];
};

export default CharacterPickToggle;
