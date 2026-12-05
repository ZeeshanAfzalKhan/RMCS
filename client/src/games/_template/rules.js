// Full rules shown by the Rules button (components/RulesSheet.jsx).
// One-sentence goal, then sections of short points. Cover the nuances too:
// edge cases, what each table setting changes, leaving, and how bots play.
export default {
  goal: 'One sentence: how you win.',
  sections: [
    { title: 'How to play', points: ['What a turn looks like.', 'What is and is not allowed.'] },
    { title: 'Winning', points: ['How a round ends.', 'Ties, draws and match wins.'] },
    { title: 'Nuances', points: ['Edge cases and tips.', 'What happens when a player leaves.'] },
    { title: 'Computer players', points: ['Easy: …', 'Medium: …', 'Hard: …'] },
  ],
};
