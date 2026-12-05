// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Be the last player with dice left.",
  "sections": [
    {
      "title": "The hand",
      "points": [
        "Everyone starts with 5 dice, rolled secretly under their cup. You only ever see your own.",
        "Players take turns bidding on how many dice of one face are on the whole table, counting everyone's dice. For example, \"seven 4s\"."
      ]
    },
    {
      "title": "Raising",
      "points": [
        "Each bid must beat the last one: more dice (of any face), or the same number of dice with a higher face.",
        "Instead of raising, you can call Liar! on the previous bid. You can't call your own bid."
      ]
    },
    {
      "title": "Calling Liar",
      "points": [
        "All dice are revealed and the matching dice are counted.",
        "If there are at least as many as bid, the bid stands and the caller loses a die. If there are fewer, the bidder loses a die.",
        "Whoever lost a die opens the next hand (or the next player, if they are out), and everyone re-rolls."
      ]
    },
    {
      "title": "Ones wild (host option)",
      "points": [
        "With ones wild, every 1 counts as whatever face is bid, and bids use faces 2–6 only.",
        "With no wilds, any face 1–6 can be bid and ones count only as ones."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "Start from your own dice. With ones wild, each unseen die matches the bid face about 1 time in 3 (1 in 6 without wilds).",
        "Bidding a face you hold several of is safer; bluffing on a face you don't hold can push others into a bad call.",
        "Players with no dice are out but stay seated to watch. The last player holding dice wins the round.",
        "If a player who still has dice leaves mid-hand, the hand is cancelled and everyone re-rolls."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: raises by one on a random face and calls once a bid claims more than half the dice.",
        "Medium: compares each bid with what it expects from its own dice plus the average of the unseen ones.",
        "Hard: works out the exact chance that a bid is true, calls below about 45%, otherwise makes the likeliest raise, and bluffs now and then."
      ]
    }
  ]
};
