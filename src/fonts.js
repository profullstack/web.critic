import { fileURLToPath } from 'node:url';

const font = (f) => fileURLToPath(new URL(`../assets/fonts/${f}`, import.meta.url));

/** resvg options: only our bundled fonts, so a frame renders the same on every box. */
export const FONT_OPTIONS = {
  font: {
    fontFiles: [font('LuckiestGuy-Regular.ttf'), font('Nunito.ttf')],
    loadSystemFonts: false,
    defaultFontFamily: 'Nunito',
  },
};
