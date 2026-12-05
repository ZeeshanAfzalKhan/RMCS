// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Be the first to reach square 100.",
  "sections": [
    {
      "title": "How to play",
      "points": [
        "Pawns start just before square 1, at the bottom left. The squares zig-zag upwards, row by row, to 100 at the top.",
        "On your turn, tap Roll and your pawn moves forward by the number rolled.",
        "Land at the foot of a ladder and you climb to its top. Land on a snake's head and you slide down to its tail."
      ]
    },
    {
      "title": "Sixes",
      "points": [
        "Rolling a 6 gives you another roll.",
        "A third 6 in a row forfeits the turn and sends your pawn back to where that turn began."
      ]
    },
    {
      "title": "Finishing (host picks in the lobby)",
      "points": [
        "Exact roll: you must land exactly on 100. A roll that would go past 100 leaves your pawn where it is.",
        "Any roll: any roll that reaches or passes 100 wins."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "This is pure luck: there are no choices to make, so everyone, bots included, simply rolls.",
        "Ladders: 4→14, 9→31, 21→42, 28→84, 36→44, 51→67, 71→91, 80→99.",
        "Snakes: 17→7, 54→34, 62→19, 64→60, 87→24, 93→73, 95→75, 98→79. Mind the snakes near the top.",
        "The first roller rotates each round. If a player leaves, the game continues; with one player left, that player wins."
      ]
    }
  ]
};
