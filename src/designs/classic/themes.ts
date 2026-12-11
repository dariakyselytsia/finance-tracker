/** Looks of the classic design: same layout, own colours and decoration (see theme.css, themes/). */
export const THEMES = ['classic', 'retro', 'matrix', 'noir', 'plum', 'sand'] as const;
export type ThemeId = (typeof THEMES)[number];

export const THEME_LABELS: Record<ThemeId, string> = {
  classic: 'Класична',
  retro: 'Ретро',
  matrix: 'Матриця',
  noir: 'Нуар',
  plum: 'Сливове скло',
  sand: 'Пісок і сутінки',
};

/** The browser's bar colour on phones, matching each theme's page. */
export const THEME_PAGE_COLOR: Record<ThemeId, string> = {
  classic: '#f6e2ea',
  retro: '#e9dde2',
  matrix: '#030703',
  noir: '#f1f0ed',
  plum: '#0d0a11',
  sand: '#eee9e1',
};
