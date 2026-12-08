// A figure's square takes a whole number of the screen's pixels, or some squares come out larger
// than others. It goes up only when nearly there, so that the figure stays within its room.
export const evenScale = (scale: number) => {
  const ratio = window.devicePixelRatio;
  return Math.max(1, Math.floor(scale * ratio + 0.35)) / ratio;
};
