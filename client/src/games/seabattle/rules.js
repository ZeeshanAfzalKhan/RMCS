// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Sink every ship in your opponent's hidden fleet before they sink yours.",
  "sections": [
    {
      "title": "Placing your fleet",
      "points": [
        "Each player has a 10×10 grid and five ships: Flagship (5), Frigate (4), Corvette (3), Submarine (3) and Patrol (2).",
        "Pick a ship, use Rotate to switch between across and down, then tap a square to place it. Tap a placed ship to pick it up. Random fleet places everything for you.",
        "Ships must be straight, inside the grid and not overlapping. They may touch each other.",
        "Press Ready. Both players place at the same time, and the battle starts when both are ready."
      ]
    },
    {
      "title": "Firing",
      "points": [
        "Players take turns firing one shot at a square in Enemy waters.",
        "You learn whether each shot hit or missed. When every square of a ship is hit, it sinks and its outline is revealed.",
        "You can't fire at the same square twice. Shots against you appear on your own fleet grid."
      ]
    },
    {
      "title": "Winning",
      "points": [
        "The first player to sink the whole enemy fleet wins the round.",
        "Both fleets are revealed on the result sheet. Who fires first alternates each round.",
        "If your opponent leaves, the match ends with no winner."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "After a hit, try the four squares around it, then follow the line once you get a second hit.",
        "While hunting, firing in a checkerboard pattern still finds every ship (the smallest is 2 long) with half the shots.",
        "When placing, avoid obvious patterns. Ships touching each other can fool an opponent who assumes they never touch."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: fires at random squares.",
        "Medium: hunts at random, then targets around hits and follows the ship's line.",
        "Hard: works out where each remaining ship could still fit, favours squares next to hits, and searches in a checkerboard."
      ]
    }
  ]
};
