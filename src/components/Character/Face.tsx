import { evenScale } from '@/components/Character/evenScale';

// The floating button's figures as marks: the face alone, from the front, on the 12 by 12 squares of
// the toolbar's rabbit (assets/icons/selection/rabbit.svg). Both halves are alike, so only the left
// one is written: a letter is a color, O the outline and the eyes unless K says otherwise.
interface FaceDrawing {
  colors: Record<string, string>;
  half: string[];
}

const FACES = {
  bear: {
    colors: { O: '#7a4f3a', A: '#e8c49a', D: '#fbf0dc' },
    half: ['.OO...', 'ODDOOO', 'ODAAAA', '.OAAAA', 'OAAAAA', 'OAAOAA', 'OAAOAA', 'OAAADD', 'OAADDO', 'OAADDD', '.OAADD', '..OOOO'],
  },
  raccoon: {
    colors: { O: '#3f3a56', B: '#c9c5d6', C: '#6d6890', W: '#fbfaff' },
    half: ['OO....', 'OWOO..', 'OWBBOO', 'OBBBBC', 'OBWWBC', 'OWCCCB', 'OCCWCW', 'OCCOCW', 'OWWWWO', 'OBWWWW', '.OBWWW', '..OOOO'],
  },
  puppy: {
    colors: { O: '#7a4e36', A: '#fff6e8', D: '#d6a273', K: '#3a2a24', P: '#f08f9b' },
    half: ['..OOOO', '.OAAAA', 'ODDAAA', 'ODDOAA', 'ODDOAA', 'ODDOKA', 'ODDOKA', 'ODDAAK', '.OOAAA', '..OAAP', '..OAAP', '...OOO'],
  },
  cat: {
    colors: { O: '#9a5f34', A: '#f9d77e', S: '#e8a74e', P: '#f3a8a0', K: '#6b3f22' },
    half: ['OO....', 'OPOO..', 'OPAAOO', 'OAASAS', 'OAASAS', 'OAAKAA', 'OAAKAA', 'OSAAAP', 'OAAAAA', 'OSAAAA', '.OAAAA', '..OOOO'],
  },
  frog: {
    colors: { O: '#3e6b4c', A: '#a8dc9c', D: '#eaf6cc', K: '#2f3a3a', P: '#f3b8b0' },
    half: ['.OOO..', 'OAAAO.', 'OAKAOO', 'OAKAAA', 'OAAAAA', 'OAAAAA', 'OAAAAA', 'OPOAAA', 'OAAOOO', 'OAADDD', '.OADDD', '..OOOO'],
  },
  monkey: {
    colors: { O: '#5e3f30', B: '#b98b6e', C: '#f6dcc4', K: '#3a2a24', P: '#d99a8a' },
    half: ['...OOO', '..OBBB', '.OBBBB', '.OBCCB', 'OOCCCC', 'OPCCKC', 'OPCCKC', 'OOCCCC', '.OBCCP', '.OBCCC', '..OCCC', '...OOO'],
  },
  hamster: {
    colors: { O: '#8a5a3c', A: '#f2b97c', W: '#fffaf2', P: '#f3b0a8', K: '#3a2a24' },
    half: ['.OOO..', '.OPPOO', '.OAAAW', 'OAAAAW', 'OAAAAW', 'OAAKWW', 'OAWKWW', 'OWWWWP', 'OPWWWW', 'OPWWWW', '.OWWWW', '..OOOO'],
  },
  squirrel: {
    colors: { O: '#1b3f94', W: '#ffffff', C: '#a9d4f2', B: '#6fa9dc', P: '#e8b5ac' },
    half: ['O.....', 'OCO...', 'OCCOOO', '.OCWWB', '.OWWWB', '.OWWWW', 'OWWOWW', 'OWWOWW', 'OPWWWP', 'OPWWWC', 'OWWWWW', '.OOOOO'],
  },
  penguin: {
    colors: { O: '#2c2f4a', A: '#5b6085', W: '#fdfdf5', Y: '#f2b24b', P: '#f3b8b0' },
    half: ['...OOO', '..OAAA', '.OAAAA', 'OAAAAA', 'OAAWWA', 'OAWWWW', 'OAWOWW', 'OAWOWW', 'OAPWYY', 'OAWWWY', '.OAWWW', '..OOOO'],
  },
  panda: {
    colors: { O: '#26262e', C: '#62627a', W: '#fbfbf6', P: '#f3b8b0' },
    half: ['.OOO..', 'OCCCO.', 'OCCWOO', 'OWWWWW', 'OWWWWW', 'OWCCWW', 'OCCOWW', 'OCCOWW', 'OWCWWO', 'OPWWWW', '.OWWWW', '..OOOO'],
  },
  fox: {
    colors: { O: '#7a3a22', A: '#f2a05a', E: '#b8603a', W: '#fff6e8', K: '#3a2a24' },
    half: ['OO....', 'OEOO..', 'OEEAOO', 'OAAAAA', 'OAAAAA', 'OAAKAA', 'OAAKAA', 'OWWAAA', 'OWWWWA', '.OWWWK', '..OWWW', '...OOO'],
  },
  hedgehog: {
    colors: { O: '#4e3426', A: '#8a6248', E: '#c49a72', D: '#f6e2c4', K: '#2f2420', P: '#f3b8b0' },
    half: ['..O.O.', '.OEOEO', 'OEAAAA', '.OAAAA', 'OEAADA', '.OADDD', 'OEDKDD', 'OADKDD', 'OEDDDK', '.OPDDD', '..ODDD', '...OOO'],
  },
  duck: {
    colors: { O: '#5d5466', W: '#fdfdf5', Y: '#f2a23f', V: '#c9772a', K: '#1f2233', P: '#f3b8b0' },
    half: ['....OO', '..OOWW', '.OWWWW', 'OWWWWW', 'OWWWWW', 'OWWKWW', 'OWWKWW', 'OPWYYY', 'OWYVVV', 'OWWYYY', '.OWWWW', '..OOOO'],
  },
  pig: {
    colors: { O: '#8a4a5a', A: '#f9c9cf', E: '#ef9fae', K: '#3a2a30' },
    half: ['OOO...', 'OEEOOO', 'OEAAAA', 'OAAAAA', 'OAAAAA', 'OAAKAA', 'OAAKAA', 'OAAEEE', 'OAAEOE', 'OAAEEE', '.OAAAA', '..OOOO'],
  },
  sheep: {
    colors: { O: '#6b5466', W: '#fdf8ea', C: '#f6dccd', H: '#e9b4a8', K: '#2f2630', P: '#f3a8a8' },
    half: ['..OO.O', '.OWWOW', 'OWWWWW', 'OWWWWW', '.OWCCC', 'OWWCCC', 'OWCKCC', 'OWCKCC', '.OPCCH', 'OWCCCC', 'OWWCCC', '.OOOOO'],
  },
  owl: {
    colors: { O: '#5a4032', B: '#b98a5e', D: '#f6e6cc', F: '#cfa97e', G: '#f2a23f', K: '#2f2420' },
    half: ['OO....', 'OBOO..', 'OBBBOO', 'OBBBBB', 'ODDDBB', 'ODDDDB', 'ODDKDG', 'ODDKDG', 'OBDDDB', 'OBFBFB', '.OBFBF', '..OOOO'],
  },
  rabbit: {
    colors: { O: '#32ccbc', W: '#ffffff', P: '#e8b5ac', C: '#f3d8c5' },
    half: ['..OO..', '.OWPO.', '.OWPO.', '.OWPO.', '.OWPOO', 'OWWWWW', 'OWWOWW', 'OWWOWW', 'OWCWWP', 'OWWWWW', '.OWWWW', '..OOOO'],
  },
} satisfies Record<string, FaceDrawing>;

const SIZE = 12;

// The figures' own order (CharacterPickToggle), so that one index is the same animal in both.
const ORDER = Object.keys(FACES) as (keyof typeof FACES)[];

const Face = ({ index, scale }: { index: number; scale: number }) => {
  const { colors, half }: FaceDrawing = FACES[ORDER[index % ORDER.length]];
  const size = SIZE * evenScale(scale);

  return (
    // At a fraction of a pixel the squares move to whole ones, past the box's edge, which would cut them.
    <svg
      aria-hidden
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      overflow="visible"
    >
      {half.flatMap((row, y) =>
        [...row].flatMap((letter, x) =>
          letter === '.'
            ? []
            : [x, SIZE - 1 - x].map((at) => (
                <rect key={`${at}-${y}`} x={at} y={y} width={1} height={1} fill={colors[letter]} />
              ))
        )
      )}
    </svg>
  );
};

export default Face;
