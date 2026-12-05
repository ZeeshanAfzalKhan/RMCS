// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Have more discs of your colour on the board when neither player can move.",
  "sections": [
    {
      "title": "How to play",
      "points": [
        "The game starts with four discs in the centre, two of each colour. The dark (lacquer) side moves first; who plays dark alternates each round.",
        "Place a disc so that one or more straight lines of your opponent's discs are trapped between the new disc and another of yours, in any of the 8 directions.",
        "Every trapped disc, in every direction, flips to your colour. A move that traps nothing is not allowed. Your legal moves are shown as dots."
      ]
    },
    {
      "title": "Passing and the end",
      "points": [
        "If you have no legal move, your turn is skipped automatically and the status bar says so.",
        "When neither player can move (usually a full board), the round ends. More discs wins; equal counts is a draw."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "Corners can never be flipped back, so they are the most valuable squares.",
        "The squares diagonally next to an empty corner are dangerous: taking one often hands your opponent the corner.",
        "Owning many discs early is not an advantage. Having more possible moves than your opponent is.",
        "The disc count can swing wildly in the last few moves, so count carefully at the end.",
        "If your opponent leaves, the match ends."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: random legal move.",
        "Medium: corners first, using a table of square values, then the most flips.",
        "Hard: searches several moves ahead weighing mobility, corners and disc count, and plays the last moves perfectly."
      ]
    }
  ]
};
