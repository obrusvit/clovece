# Člověče, nezlob se

Open `index.html` in a browser. No build step, no server.

<img src="docs/clovece.png" alt="The board in the middle of a four-player game" width="480">

- `engine.js` – rules and computer player, shared by the page and the simulator
- `index.html` – the game
- `test/` – `node --test test/`
- `sim/strategies.js` – tournament behind the strategy section: `node sim/strategies.js [games] [2|4]`
- `sim/tune.js` – searches for the computer player's weights: `node sim/tune.js <2|4>`

## Rules as implemented

- 2–4 players, four pieces each, everyone starts with all pieces in the base.
- A 6 rolls again; you decide what to do once the roll is finished.
- Each 6 may enter one piece. What is left moves **one** piece by the total (6 + 4 = 10 in one jump,
  the square after 6 is not touched).
- If no piece can use the full total, sixes are dropped until something fits.
- With no piece able to move on the board you get three attempts at a 6.
- Landing on an opponent sends that piece back to its base. You cannot land on your own piece.
- Pieces may be jumped over, also in the final area. The final area needs an exact roll.
- You must move if you can. The first player with four pieces in the final area wins.
