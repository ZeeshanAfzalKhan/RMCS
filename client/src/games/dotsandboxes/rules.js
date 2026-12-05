// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Claim the most boxes by drawing the fourth side of each square.",
  "sections": [
    {
      "title": "How to play",
      "points": [
        "On your turn, draw one line between two neighbouring dots.",
        "If your line completes the fourth side of a box, the box is yours and you must draw another line.",
        "One line can complete two boxes at once. Keep going for as long as you keep completing boxes (the banner shows your combo)."
      ]
    },
    {
      "title": "Winning",
      "points": [
        "When every line is drawn, the player with the most boxes wins the round.",
        "If players tie on boxes, all of them share the win and each gets a match win.",
        "The starting player rotates each round."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "Avoid drawing the third side of a box: it hands the box to the next player.",
        "Late in the game every move gives something away. Count the chains (rows of boxes that fall one after another) and make your opponent open the long ones.",
        "Advanced trick: when taking a chain, leave the last two boxes for your opponent with a single line (a double-cross). They must take them and then open the next chain for you.",
        "Grid size (5×5 to 8×8 dots) is picked by the host. Bigger grids mean longer chains.",
        "If a player leaves, the game continues with the rest; with only one player left, that player wins."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: takes any free box, otherwise random.",
        "Medium: takes boxes, avoids third sides, and gives away the fewest boxes when forced.",
        "Hard: medium plus chain counting and the double-cross (in 2-player games)."
      ]
    }
  ]
};
