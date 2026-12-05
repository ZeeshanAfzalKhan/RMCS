// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Be the first to complete the target number of lines on your own secret grid.",
  "sections": [
    {
      "title": "Set-up",
      "points": [
        "Everyone secretly fills a 5×5 grid with the numbers 1 to 25, each exactly once.",
        "Tap empty squares to place 1, 2, 3… in order, or tap Shuffle. Tap a placed number to take it back.",
        "Press Lock in when all 25 are placed. Calling starts once everyone is locked in. There is no timer."
      ]
    },
    {
      "title": "Calling",
      "points": [
        "Players take turns calling any number that hasn't been called yet by tapping it on their grid.",
        "A called number is crossed off on everyone's grid, wherever it sits, not just the caller's.",
        "A line is a full row, column or diagonal of crossed-off numbers (12 possible). Each line lights one letter of B-I-N-G-O."
      ]
    },
    {
      "title": "Winning",
      "points": [
        "The round ends on the first call that gives anyone the target number of lines: 5 by default, or 3 or 4 if the host chose.",
        "If several players reach the target on the same call, they all share the win.",
        "Every grid is revealed on the result sheet. The first caller rotates each round."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "Grids are private, but line counts are public. Watch who is close.",
        "Every call also helps anyone who has that number in a useful spot, so prefer numbers that finish your own lines.",
        "The centre square and the diagonals belong to more lines, so numbers there are worth more.",
        "If a player leaves, the game continues with the rest; with one player left, that player wins."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "All bots arrange a random grid (no arrangement is better than another) and never see other grids.",
        "Easy calls at random. Medium finishes lines when it can and builds its fullest lines. Hard plans the fewest calls to reach the target.",
        "Calls are shared, so luck still matters even against Hard."
      ]
    }
  ]
};
