// The common building blocks offered by the insert menu, each with a short explanation key.
export const PIECES: { insert: string; key: string }[] = [
  { insert: '^', key: 'regex.piece.start' },
  { insert: '$', key: 'regex.piece.end' },
  { insert: '.', key: 'regex.piece.any' },
  { insert: '\\d', key: 'regex.piece.digit' },
  { insert: '\\w', key: 'regex.piece.word' },
  { insert: '\\s', key: 'regex.piece.space' },
  { insert: '\\b', key: 'regex.piece.boundary' },
  { insert: '[a-z]', key: 'regex.piece.set' },
  { insert: '[^ ]', key: 'regex.piece.notset' },
  { insert: '+', key: 'regex.piece.plus' },
  { insert: '*', key: 'regex.piece.star' },
  { insert: '?', key: 'regex.piece.optional' },
  { insert: '{2,4}', key: 'regex.piece.count' },
  { insert: '|', key: 'regex.piece.or' },
  { insert: '(...)', key: 'regex.piece.group' },
  { insert: '\\.', key: 'regex.piece.escape' },
];
