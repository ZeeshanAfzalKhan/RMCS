// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Bring all of your tokens round the board and into home before anyone else.",
  "sections": [
    {
      "title": "Starting out",
      "points": [
        "2–4 players, each with 2 tokens (quick) or 4 (classic), chosen by the host. Tokens start in your coloured base.",
        "You need a 6 to bring a token out of base onto your start square.",
        "With 2 players, you sit in opposite corners."
      ]
    },
    {
      "title": "Moving",
      "points": [
        "Tap Roll, then tap the token you want to move (movable tokens pulse). It moves clockwise by the number rolled.",
        "After a full lap, a token turns up your own coloured home column and into the centre. You need the exact roll to reach home.",
        "If no token can move, the turn passes automatically."
      ]
    },
    {
      "title": "Capturing and safety",
      "points": [
        "Land exactly on an opponent's token and it goes back to their base. All opponent tokens on that square are captured.",
        "The four start squares and the four star squares are safe: nobody can be captured there.",
        "Your own tokens can share a square."
      ]
    },
    {
      "title": "Bonus rolls",
      "points": [
        "Rolling a 6, capturing a token, or bringing a token home gives you another roll.",
        "Three 6s in a row forfeit the turn: the third 6 isn't played.",
        "The move that brings your last token home ends the round, with no extra roll."
      ]
    },
    {
      "title": "Winning and nuances",
      "points": [
        "The first player to bring every token home wins. Wins add up across rounds, and the first player rotates.",
        "A token sitting 1–6 squares ahead of an opponent's token can be hit next turn. Prefer safe squares, or keep your distance.",
        "Tokens in base are safe, but having several on the board gives you more choices for each roll.",
        "If a player leaves, their tokens are removed and the game continues; with one player left, that player wins."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: random legal token.",
        "Medium: captures first, then reaches home, leaves base, moves to safety, otherwise advances its furthest token.",
        "Hard: weighs progress, captures, safety and how many enemy tokens could hit each landing square, and moves threatened tokens away."
      ]
    }
  ]
};
