// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Capture all of your opponent's pieces, or leave them with no legal move.",
  "sections": [
    {
      "title": "Moving",
      "points": [
        "English draughts: an 8×8 board, played on the dark squares only. Each player starts with 12 pieces, and you always see your own pieces at the bottom.",
        "Dark (lacquer) moves first; who plays dark alternates each round.",
        "Men move one square diagonally forward. Tap a piece to select it, then tap a highlighted square."
      ]
    },
    {
      "title": "Capturing",
      "points": [
        "Jump diagonally over an enemy piece onto the empty square beyond it to capture it.",
        "Captures are compulsory: if any capture is possible, you must capture. Pieces that can capture glow.",
        "If the capturing piece can jump again, it must keep jumping, one jump per tap. Only that piece may move until the chain ends.",
        "When you have a choice of captures you may pick any of them, not necessarily the longest."
      ]
    },
    {
      "title": "Kings",
      "points": [
        "A man that reaches the far row is crowned king (marked with a crown). Being crowned ends the turn, even if another jump looked possible.",
        "Kings move and capture diagonally, both forwards and backwards."
      ]
    },
    {
      "title": "Ending the round",
      "points": [
        "You lose if you have no pieces left, or no legal move on your turn.",
        "If 40 moves each pass with no capture and no crowning, the round is a draw.",
        "If your opponent leaves, the match ends."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "Because captures are forced, you can offer a piece as bait to set up a double jump in return.",
        "Keep your back row filled as long as you can, so your opponent can't easily crown.",
        "Kings are worth much more than men; racing for a crown is often right."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: random legal move.",
        "Medium: looks two moves ahead (material, kings, advancement).",
        "Hard: searches 6 or more moves ahead and follows capture chains to the end."
      ]
    }
  ]
};
