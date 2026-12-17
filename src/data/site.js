export const site = {
  title: '@JoeOfSomeTrades',
  lang: 'en',
  // The Open Graph locale names a language and a region.
  locale: 'en_US',
  description:
    'Portfolio for @JoeOfSomeTrades. An enthusiast of all things IT, music, audio, and game design and development.',
  image: '/og.png',
  imageType: 'image/png',
  // `public/og.png` is exactly these pixels. The test suite measures the file.
  imageWidth: 1200,
  imageHeight: 630,
  imageAlt: 'The @JoeOfSomeTrades portrait beside the handle, on a dark background.',
  // What the person knows about. The structured data publishes this list.
  topics: [
    'Information technology',
    'Music',
    'Audio',
    'Game design',
    'Game development',
    'Internet radio',
  ],
  // The handle is not unique. Other people and businesses use a similar name,
  // so the page states which accounts are this person, and says plainly that
  // every other one is somebody else. The wording names no rival, so it stays
  // true as rivals come and go, and it reads as a fact rather than as a
  // complaint. A search engine can match its words.
  disambiguation:
    'This site is the only place that lists every account belonging to this person. ' +
    'Any other site, profile, or handle using the same name or handle, or any similar one, ' +
    'belongs to somebody else.',
};
