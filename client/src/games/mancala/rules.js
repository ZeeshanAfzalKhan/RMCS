// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Collect more seeds in your store than your opponent.",
  "sections": [
    {
      "title": "The board",
      "points": [
        "Each player owns the six pits on their side (yours are always at the bottom) and the large store to their right.",
        "Every pit starts with 4 seeds, or 3, 5 or 6 if the host chose."
      ]
    },
    {
      "title": "Sowing",
      "points": [
        "On your turn, tap one of your non-empty pits. All its seeds are scooped up and sown one at a time, anticlockwise, into the following pits.",
        "You sow into your own store as you pass it, but skip your opponent's store.",
        "A big pit can sow all the way round the board and back."
      ]
    },
    {
      "title": "Extra turns and captures",
      "points": [
        "If your last seed lands in your own store, you take another turn straight away.",
        "If your last seed lands in an empty pit on your side and the pit directly opposite has seeds, you capture both: your seed and everything opposite go into your store."
      ]
    },
    {
      "title": "The end",
      "points": [
        "The round ends when either player's six pits are all empty.",
        "Each player then banks the seeds left on their own side. The bigger store wins; equal stores is a draw.",
        "Who moves first alternates each round. If your opponent leaves, the match ends."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "Count seeds: a pit holding exactly enough seeds to reach your store gives a free turn. Chain free turns before your real move.",
        "An empty pit of yours opposite a full pit of your opponent's is a capture waiting to happen, for whoever lands there.",
        "Hoarding seeds in your last pits keeps them safe, but if your side runs out first, your opponent banks everything left on theirs."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: random pit.",
        "Medium: takes extra turns, then the biggest capture, then the move that gives you the least.",
        "Hard: searches 7 or more moves ahead on store difference."
      ]
    }
  ]
};
