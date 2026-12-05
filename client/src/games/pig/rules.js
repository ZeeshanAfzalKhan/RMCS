// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Be the first to bank the target score: 100, or 50 for a short game.",
  "sections": [
    {
      "title": "Your turn",
      "points": [
        "Roll the die as many times as you like. Each 2–6 is added to your turn total.",
        "Roll a 1 and you bust: the turn total is lost and the die passes to the next player straight away.",
        "Press Hold to bank your turn total into your score and pass the die. You must roll at least once before holding."
      ]
    },
    {
      "title": "Winning",
      "points": [
        "You win as soon as you bank enough to reach the target. You must hold to win: points past the target count only once banked.",
        "The first player rotates each round. 2 to 6 players."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "Every roll has a 1-in-6 chance of losing the whole turn total. Many players hold at about 20 points.",
        "Adjust to the scores: if a rival is about to win you may need to keep rolling for a big turn; if you're well ahead, bank small safe totals.",
        "Rolls come from the server and can't be predicted or influenced.",
        "If a player leaves, their banked points go with them and the game continues; with one player left, that player wins."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: holds at a random 8–15.",
        "Medium: holds at 20, or as soon as holding would win.",
        "Hard: holds at about 21, adjusted for the score gap; if a rival is close to winning, it keeps rolling until it can win."
      ]
    }
  ]
};
