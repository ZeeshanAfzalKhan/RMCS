// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Be first to place five (or more) of your stones in an unbroken line.",
  "sections": [
    {
      "title": "How to play",
      "points": [
        "Players take turns placing one stone on any empty intersection, anywhere on the board. There is no gravity.",
        "Black always moves first. Who plays Black alternates each round.",
        "Five in a row across, up and down, or diagonally wins at once. These are free-style rules, so six or more in a row also wins."
      ]
    },
    {
      "title": "Board and draws",
      "points": [
        "The host picks the grid: 13×13, 15×15 (standard) or 19×19.",
        "If the board fills with no line of five, the round is a draw (very rare).",
        "On a phone, the first tap shows a preview stone and a second tap on the same point places it, so you don't misplace stones on a small screen."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "An open three (three in a row with both ends empty) must be answered: if you ignore it, it becomes an open four, which can't be stopped.",
        "A four with one open end must be blocked at once.",
        "The winning technique is the double threat: one move that makes two open threes, or a four and an open three, at the same time.",
        "Moving first is a real advantage in free-style Gomoku, which is why Black alternates each round.",
        "If your opponent leaves, the match ends."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: plays near existing stones at random and only sometimes finishes a five.",
        "Medium: scores every point for fives, fours and open threes, attacking and defending.",
        "Hard: never misses a five or a block, finds forced wins built from consecutive fours, and searches ahead over its best points."
      ]
    }
  ]
};
