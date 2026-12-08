// yellow-bodied sheet for dark mode: the invert filter turns a white body black
import standingDark from '@/assets/character/standing_dark.png';
import standing from '@/assets/character/standing.png';
import { evenScale } from '@/components/Character/evenScale';
import { useEffect, useState } from 'react';

const CharacterStanding = ({
  scale: askedScale,
  marginLeft,
  invert,
  dark,
}: {
  scale: number;
  marginLeft: string;
  invert?: boolean;
  dark?: boolean;
}) => {
  const [frame, setFrame] = useState(0);
  const scale = evenScale(askedScale);

  const frameWidth = 14;
  const frameHeight = 17;
  const frameSpacing = 34;
  const totalFrames = 8;

  const x = -(frameWidth + frameSpacing) * frame;

  useEffect(() => {
    const interval = setInterval(() => {
      setFrame((prev) => (prev + 1) % totalFrames);
    }, 110);
    return () => {
      clearInterval(interval);
    };
  }, []);

  return (
    <div
      className="sz:shrink-0 sz:mr-[0px] sz:mb-[0px] sz:mt-[0px]"
      style={{
        width: `${frameWidth * scale}px`,
        height: `${frameHeight * scale}px`,
        backgroundImage: `url(${dark ? standingDark : standing})`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: `${x * scale}px 0px`,
        backgroundSize: `auto ${frameHeight * scale}px`,
        imageRendering: 'pixelated',
        marginLeft: marginLeft,
        filter: invert ? 'invert(1) hue-rotate(180deg)' : 'none',
      }}
    />
  );
};

export default CharacterStanding;
