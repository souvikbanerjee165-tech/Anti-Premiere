import { loadFont as loadNotoBengali } from '@remotion/google-fonts/NotoSansBengali';
import { loadFont as loadHindSiliguri } from '@remotion/google-fonts/HindSiliguri';
import { loadFont as loadMontserrat } from '@remotion/google-fonts/Montserrat';

const noto = loadNotoBengali('normal', {
  weights: ['500', '700', '800'],
  subsets: ['bengali', 'latin'],
  ignoreTooManyRequestsWarning: true,
});

const hind = loadHindSiliguri('normal', {
  weights: ['500', '700'],
  subsets: ['bengali', 'latin'],
  ignoreTooManyRequestsWarning: true,
});

const montserrat = loadMontserrat('normal', {
  weights: ['700', '900'],
  subsets: ['latin'],
  ignoreTooManyRequestsWarning: true,
});

export const FONT_BENGALI = `${noto.fontFamily}, ${hind.fontFamily}, 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif`;
export const FONT_SUBTITLE = `${hind.fontFamily}, ${noto.fontFamily}, 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif`;
export const FONT_DISPLAY = `${noto.fontFamily}, ${montserrat.fontFamily}, 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif`;

export async function waitForAllFonts(): Promise<void> {
  await Promise.all([noto.waitUntilDone(), hind.waitUntilDone(), montserrat.waitUntilDone()]);
}
