import { insideKite } from './runtime';

export interface Photo { file: string; page: string; by: string; high: string; low: string }

const PHOTOS: Photo[] = [
  { file: 'photo-1519681393784-d120267933ba', page: 'phIFdC6lA4E', by: 'Benjamin Voros', high: '#545F8A', low: '#374455' },
  { file: 'photo-1506905925346-21bda4d32df4', page: '1527pjeb6jg', by: 'Sam Ferrara', high: '#958893', low: '#3E4962' },
  { file: 'photo-1468581264429-2548ef9eb732', page: 'IZ01rjX0XQA', by: 'Thomas Vimare', high: '#ADC7DD', low: '#507893' },
  { file: 'photo-1511884642898-4c92249e20b6', page: '2Hzmz15wGik', by: 'pine watt', high: '#78867D', low: '#2D352B' },
  { file: 'photo-1483728642387-6c3bdd6c93e5', page: 'g30P1zcOzXo', by: 'Daniel Leone', high: '#5C878F', low: '#476467' },
  { file: 'photo-1419833173245-f59e1b93f9ee', page: 'E9aetBe2w40', by: 'Sam Schooler', high: '#375389', low: '#7D90AF' },
  { file: 'photo-1501785888041-af3ef285b470', page: 'T7K4aEPoGGk', by: 'Pietro De Grandi', high: '#878884', low: '#569887' },
  { file: 'photo-1598332504664-4717290189e5', page: 'S0js7rafNAI', by: 'Lukas Leitner', high: '#44424A', low: '#413839' },
  { file: 'photo-1518837695005-2083093ee35b', page: '6ArTTluciuA', by: 'Matt Hardy', high: '#BDC7CA', low: '#426977' },
  { file: 'photo-1448375240586-882707db888b', page: 'sp-p7uuT0tw', by: 'Sebastian Unrau', high: '#59575D', low: '#454243' },
  { file: 'photo-1464822759023-fed622ff2c3b', page: 'Bkci_8qcdvQ', by: 'Kalen Emsley', high: '#7D94A7', low: '#454D43' },
  { file: 'photo-1507525428034-b723cf961d3e', page: 'KMn4VEeEPR8', by: 'Sean Oulashin', high: '#BEC1BC', low: '#BCB4AE' },
  { file: 'photo-1508402476522-c77c2fa4479d', page: 'a0TJ3hy-UD8', by: 'Phil Botha', high: '#1F2F51', low: '#111524' },
  { file: 'photo-1418065460487-3e41a6c84dc5', page: 'TFyi0QOx08c', by: 'Jay Mantri', high: '#EAE6DD', low: '#3B4B4C' },
  { file: 'photo-1486870591958-9b9d0d1dda99', page: 'dR_q93lfaTw', by: 'Jeremy Bishop', high: '#8592A1', low: '#534225' },
  { file: 'photo-1464983953574-0892a716854b', page: 'kk3W5-0b6e0', by: 'Dino Reichmuth', high: '#58606A', low: '#454342' },
  { file: 'photo-1502252430442-aac78f397426', page: 'OYFHT4X5isg', by: 'Dan Otis', high: '#383E38', low: '#1F2721' },
];

const DAY_MS = 86_400_000;

export function photoOfTheDay(date: Date, step = 0): Photo {
  const day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / DAY_MS);
  const index = (day + step) % PHOTOS.length;
  return PHOTOS[(index + PHOTOS.length) % PHOTOS.length];
}

export function photoAddress(photo: Photo): string {
  const address = `https://images.unsplash.com/${photo.file}?w=2560&q=80&fm=jpg&fit=max`;
  return insideKite ? `chrome://image?url=${encodeURIComponent(address)}&staticEncode=true&encodeType=webp` : address;
}

export const photoPage = (photo: Photo) => `https://unsplash.com/photos/${photo.page}`;

export function loadPhoto(photo: Photo): Promise<string> {
  const address = photoAddress(photo);
  const image = new Image();
  image.referrerPolicy = 'no-referrer';
  image.src = address;
  return image.decode().then(() => address);
}
