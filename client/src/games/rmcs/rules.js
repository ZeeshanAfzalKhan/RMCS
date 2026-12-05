// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Score the most points over the rounds by drawing good chits, and, as the Sipahi, by catching the Chor.",
  "sections": [
    {
      "title": "The roles",
      "points": [
        "Four chits are shuffled and dealt, one each: Raja (king), Mantri (minister), Sipahi (soldier) and Chor (thief).",
        "Tap your chit to look at your role. Nobody else can see it.",
        "Raja scores +1000 and Mantri +800 every round, whatever happens."
      ]
    },
    {
      "title": "The catch",
      "points": [
        "Once all four players have looked, the Raja and the Sipahi are revealed to everyone.",
        "The Sipahi must work out which of the two hidden players is the Chor and point at them.",
        "Right guess: the Sipahi scores +500 and the Chor scores 0. Wrong guess: the Chor steals the 500 and the Sipahi scores 0."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "Roles are shuffled fresh every round, so luck evens out over a long match.",
        "Watch faces and table talk: the Chor's best weapon is acting exactly like the Mantri.",
        "Scores add up across rounds. The host starts the next round from the result sheet.",
        "Exactly 4 players are needed. If someone leaves mid-round, the round is cancelled and the room returns to the lobby, keeping everyone's scores.",
        "There are no computer players for this game: it is all about reading people."
      ]
    }
  ]
};
