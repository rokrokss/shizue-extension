// Where the selection toolbar and what hangs from it stand, kept inside the window.

export type Viewport = { width: number; height: number };

export const TOOLBAR_HEIGHT = 32;
export const TIP_HEIGHT = 22;

// Between the toolbar and the window's edge.
const EDGE = 8;
// Between the toolbar and its menu, and the room the tallest menu wants.
const MENU_GAP = 6;
const MENU_HEIGHT = 290;

export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max));

// The window without its scrollbars, which innerWidth counts in and which cover what is under them.
export const viewport = (): Viewport => ({
  width: document.scrollingElement?.clientWidth || window.innerWidth,
  height: document.scrollingElement?.clientHeight || window.innerHeight,
});

// Under the end of the selection, or over it when the window ends before the toolbar's tooltips. A
// menu opens on the side with room for it, and scrolls when neither has enough.
export const placeToolbar = (
  box: { x: number; top: number; bottom: number },
  width: number,
  menuWidth: number,
  view: Viewport
) => {
  const below = box.bottom + EDGE + TOOLBAR_HEIGHT + TIP_HEIGHT <= view.height;
  const top = below ? box.bottom + EDGE : Math.max(EDGE, box.top - TOOLBAR_HEIGHT - EDGE);
  const left = clamp(box.x - 40, EDGE, view.width - width - EDGE);
  const over = top - MENU_GAP - EDGE;
  const under = view.height - top - TOOLBAR_HEIGHT - MENU_GAP - EDGE;
  const menuAbove = under < MENU_HEIGHT && over > under;
  return {
    left,
    top,
    menuMaxHeight: menuAbove ? over : under,
    // From the toolbar.
    menuPlace: {
      left: clamp(3, EDGE - left, view.width - menuWidth - EDGE - left),
      ...(menuAbove
        ? { bottom: TOOLBAR_HEIGHT + MENU_GAP }
        : { top: TOOLBAR_HEIGHT + MENU_GAP }),
    },
  };
};

// A ref for words as wide as their language makes them: moves them in when they cross the window's
// left or right edge.
export const keepInWindow = (element: HTMLElement | null) => {
  if (!element) return;
  const { left, right } = element.getBoundingClientRect();
  const move = Math.max(4 - left, Math.min(0, viewport().width - 4 - right));
  if (move) element.style.marginLeft = `${move}px`;
};
