/** Credits screen text (capitals, digits and the pixel font's punctuation only). Edit freely. */
export interface CreditLine {
  role: string;
  who: string;
}

export const CREDITS_TITLE = 'HEXAPOD HAMMER';
export const CREDITS_TAGLINE = 'THE HEXAPOD KEEPS PEOPLE SAFE';

export const CREDITS: readonly CreditLine[] = [
  { role: 'GAME DESIGN', who: 'ARSJOBUS' },
  { role: 'PROGRAMMING', who: 'ARSJOBUS AND CLAUDE' },
  { role: 'PIXEL ART', who: 'DRAWN IN CODE BY GEN ASSETS' },
  { role: 'MUSIC', who: 'ORIGINAL DUBSTEP TRACK' },
  { role: 'ENGINE', who: 'PHASER 3 AND TYPESCRIPT' },
];

export const CREDITS_THANKS = 'THANKS FOR PLAYING!';
