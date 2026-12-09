/* Punchlines shown on the full-screen "thanks" overlay after a review
   is submitted. One is picked at random so repeat reviewers get variety. */

export const PUNCHLINES = [
  "You just made my day ✦ seriously.",
  "Thanks for the review — you rock.",
  "Feedback like yours keeps me building.",
  "Grateful you took the time ✨",
  "Boom — review received. Thank you.",
  "You're the reason this portfolio keeps leveling up.",
];

export default function randomPunchline(prev) {
  let line = PUNCHLINES[Math.floor(Math.random() * PUNCHLINES.length)];
  // Avoid repeating the same punchline twice in a row.
  if (line === prev && PUNCHLINES.length > 1) {
    const others = PUNCHLINES.filter((p) => p !== prev);
    line = others[Math.floor(Math.random() * others.length)];
  }
  return line;
}
