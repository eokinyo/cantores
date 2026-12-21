// Twelve guided five minute lessons, anchored in the seven hymns.
// phrases: zero based phrase indices of the hymn; hand: the hand mode the lesson starts in.
export const LESSONS = [
  { id: 1, title: 'Finding Middle C and Keyboard Landmarks', focus: 'Posture, curved fingers (1 to 5), the groups of two and three black keys, a C4 to G4 five finger walk.', hymnId: 'salve-regina', phrases: [0], hand: 'rh', tempo: 0.6 },
  { id: 2, title: 'Your First Hymn Phrase', focus: 'Moving smoothly around E4 to A4 and feeling the dotted quarter plus eighth.', hymnId: 'o-sanctissima', phrases: [0], hand: 'rh', tempo: 0.6 },
  { id: 3, title: 'Climbing to High C', focus: 'Reaching C5 cleanly with finger 5 and gentle phrasing.', hymnId: 'o-sanctissima', phrases: [0, 1], hand: 'rh', tempo: 0.7 },
  { id: 4, title: 'Reading the Treble Staff', focus: 'Recognising C4 to C5 on lines and spaces. Try turning note names off.', hymnId: 'salve-regina', phrases: [0, 1, 2], hand: 'rh', tempo: 0.7 },
  { id: 5, title: 'Finishing O Sanctissima (Right Hand)', focus: 'Descending stepwise motion and the full sixteen bar form.', hymnId: 'o-sanctissima', phrases: [0, 1, 2, 3], hand: 'rh', tempo: 0.8 },
  { id: 6, title: 'Meet the Left Hand and Bass Clef', focus: 'Bass clef landmarks C3, F3 and G3 with a steady whole note pulse.', hymnId: 'o-sanctissima', phrases: [0, 1, 2, 3], hand: 'lh', tempo: 0.7 },
  { id: 7, title: 'Hands Together: O Sanctissima', focus: 'The right hand melody over sustained left hand bass notes at 60% tempo.', hymnId: 'o-sanctissima', phrases: [0, 1, 2, 3], hand: 'both', tempo: 0.6 },
  { id: 8, title: 'Gregorian Flow: Tantum Ergo', focus: 'Free chant pulse and the white key Phrygian melody of Mode III.', hymnId: 'tantum-ergo', phrases: [0, 1, 2, 3, 4, 5], hand: 'rh', tempo: 0.7 },
  { id: 9, title: 'Marian Antiphon: Alma Redemptoris Mater', focus: 'Longer chant arches (C4 to D5) with calm breath pauses.', hymnId: 'alma-redemptoris', phrases: [0, 1], hand: 'rh', tempo: 0.7 },
  { id: 10, title: 'Pentecost Hymn: Veni Creator Spiritus', focus: 'Upper staff reading (F4 to E5) and Mode VIII cadences.', hymnId: 'veni-creator', phrases: [0, 1, 2, 3], hand: 'rh', tempo: 0.7 },
  { id: 11, title: 'Your First Black Key: Adoro Te Devote', focus: 'Reading a one flat key signature and playing B\u266d4 with finger 3.', hymnId: 'adoro-te', phrases: [0, 1, 2, 3], hand: 'rh', tempo: 0.7 },
  { id: 12, title: 'Christmas Week Recital: Silent Night', focus: 'The 3/4 lullaby sway, then a full hands together performance.', hymnId: 'silent-night', phrases: [0, 1, 2, 3, 4, 5], hand: 'rh', tempo: 0.8 },
];
export const LESSON_MINUTES = 5;
export function getLesson(id) { return LESSONS.find((l) => l.id === Number(id)); }
