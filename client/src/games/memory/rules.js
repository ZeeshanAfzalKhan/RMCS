// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Find the most matching pairs.",
  "sections": [
    {
      "title": "How to play",
      "points": [
        "Cards with parlour motifs are dealt face down: 8, 12 or 18 pairs, picked by the host (4×4, 4×6 or 6×6).",
        "On your turn, turn over two cards.",
        "If they match, you keep the pair (it's tinted in your colour) and take another turn."
      ]
    },
    {
      "title": "No match",
      "points": [
        "If they don't match, both cards stay face up until the next card is turned, and the turn passes to the next player.",
        "That is your moment to memorise them: everyone sees every card that is turned."
      ]
    },
    {
      "title": "Winning",
      "points": [
        "When every pair has been found, the player with the most pairs wins. Tied players share the win.",
        "The first player rotates each round. 2 to 6 players."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "Turn an unknown card first. If it matches a card you remember, go straight to its twin.",
        "If your first card is new and you don't know where its twin is, turning a card you already know second reveals nothing new to your rivals.",
        "If a player leaves, the pairs they found stay on the table and the game continues; with one player left, that player wins."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Bots only remember what has been shown face up, exactly like you.",
        "Easy remembers the last 2 cards shown, Medium the last 10, Hard every card. All of them take a pair they remember."
      ]
    }
  ]
};
