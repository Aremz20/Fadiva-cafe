import localFont from 'next/font/local';

/**
 * Nunito Sans for headings, close to the lettering on Fadiva's flyers, with its
 * heavy italic for the two slogans. Inter for body text.
 *
 * The files are kept here rather than fetched from Google on every build: one
 * bad answer from Google used to be enough to stop a release. Both fonts are
 * under the SIL Open Font License (see the LICENSE files).
 *
 * "ext" holds the ₦ sign and ṣ; "dots" holds ẹ, ọ and their tone marks, so Yoruba
 * and Igbo names look right. Browsers only download them for text that needs
 * them. Next requires literal values here, so the ranges are repeated.
 */
const display = localFont({
  src: './nunito-sans-latin.woff2',
  weight: '200 1000',
  variable: '--font-display-latin',
  display: 'swap',
  adjustFontFallback: 'Arial',
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
    },
  ],
});
const displayExt = localFont({
  src: './nunito-sans-latin-ext.woff2',
  weight: '200 1000',
  variable: '--font-display-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
    },
  ],
});
const displayDots = localFont({
  src: './nunito-sans-dots.woff2',
  weight: '200 1000',
  variable: '--font-display-dots',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB',
    },
  ],
});
/** The slogans only. They are plain English, so the basic file is enough. */
const slogan = localFont({
  src: './nunito-sans-latin-italic.woff2',
  weight: '200 1000',
  style: 'italic',
  variable: '--font-slogan',
  display: 'swap',
  preload: false,
  adjustFontFallback: 'Arial',
});
const sans = localFont({
  src: './inter-latin.woff2',
  weight: '100 900',
  variable: '--font-sans-latin',
  display: 'swap',
  adjustFontFallback: 'Arial',
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
    },
  ],
});
const sansExt = localFont({
  src: './inter-latin-ext.woff2',
  weight: '100 900',
  variable: '--font-sans-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF',
    },
  ],
});

const sansDots = localFont({
  src: './inter-dots.woff2',
  weight: '100 900',
  variable: '--font-sans-dots',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB',
    },
  ],
});

/** For <html>. tailwind.config.ts puts these two first, or ₦ and ẹ would fall back to Arial. */
export const fontVariables = [display, displayExt, displayDots, slogan, sans, sansExt, sansDots].map((f) => f.variable).join(' ');
