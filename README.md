![Chess Imperium](./chess-imperium.png)

> **The ideal game takes five minutes to explain, a lifetime to master and never interferes with a good conversation.**

**Chess Imperium** is an offline 3D chess game played across eight stacked boards. Start with a classic army of 16 or command 128 pieces per side in Empire mode.

## Run

Double-click `index.html` in a browser. Extract the whole folder first. Keep `engine.js`, `position.js`, `court.js`, `coronation.js`, `app.js`, `styles.css` and the `portraits` folder together. The game runs offline without a server. Ivory moves first. No start command is needed.

Tap Map or press M to select pieces and destinations on an overhead board. Dots beside level numbers indicate legal destinations. If WebGL 2 is unavailable the map opens automatically and moves happen without 3D animations.

## Reading the position

Select the material score to see both armies by piece, current points and surviving royals. A pawn is worth 1, a knight or bishop 3, a rook 5 and a queen 9. Promotion changes the balance immediately. These conventional weights are provisional on eight levels. The crown counters show Ivory first and Obsidian second. Kings carry no material points. Checkmate decides the winner even when the losing army has more material.

Press **H** or tap **Hint** to reveal up to two immediate lines. Red shows the highest priority threat to your side, gold your most valuable available capture. Check comes first, then the emperor, vassals and material. Ties favour a cheaper attacker. No search of replies is performed. A highlighted trade may still be a trap.

The 3D arrows cross levels. The map shows rings and same-level arrows. Tap an endpoint in the report to visit its level. For en passant the arrow points at the landing square. Both sides start charged. An empty scan is free. Reopen or hide a report until you move. Spend a hint on your first turn and it returns on your fourth, independently of your opponent.

**Theatre** plays a duel for the attacker and a brief illustrated scene for the fallen piece. Royal succession and checkmate have separate endings. The portraits are allegorical scenes shared by both armies. **Quick play** resolves moves immediately and is the initial setting for reduced motion. A browser without WebGL uses instant play. Toggle sound separately. Both settings persist when local storage is available.

In Empire with Theatre enabled, a new Emperor receives the crown after succession. Obsidian’s heir crowns himself. Ivory’s heir kneels before the Patriarch. Both ceremonies follow the same succession rules. Open **Controls & rules** to watch either ceremony during a game, even in map mode. Press Space, Escape or Skip to return to play.

## Match types

Opening index.html starts Empire with all eight levels populated. Choose **New match** to switch formations. Reset match restarts the current formation.

- Classic starts all 32 pieces on level 1. Checkmate the opposing king to win.
- Empire starts 32 pieces on each of eight levels. Each side has one emperor on level 1 and seven vassal kings. Gold rings mark the emperor. All eight royals move like kings. If the emperor falls, the surviving king on the lowest current level succeeds, with ties decided by file A to H and then rank 1 to 8. Capture seven opposing royals, then checkmate the last emperor.
- In Empire, press F or tap Solo to isolate one level. Choose other levels with 1–8 or the level buttons. Press F again or tap All to restore the full view. All levels remain in play.

## Royal protection and special moves

Each side gains protection independently. In Classic the king is protected from the opening move. In Empire, royals can move into danger and be captured until only one remains on their side. The last emperor is protected immediately, even when the other side still has all eight royals.

An attack on a protected royal is check. Only moves that leave that royal safe are legal. Threats count across every level, including hidden ones. With no legal reply, check is checkmate. A side with no legal moves and no check draws by stalemate.

- **Castling** works on each starting plane. Select a royal on file E and move to C or G. The rook moves to D or F respectively. Both pieces must be unmoved, all intervening squares empty, and the royal’s starting, crossing and landing squares safe. These castling restrictions also apply to capturable royals.
- **Promotion** is compulsory on the opposing back rank on any level. Choose a queen, rook, bishop or knight before the next turn.
- **En passant** lasts only for the immediate reply to a two-rank pawn advance. A pawn that attacks the skipped square can land there and remove the advancing pawn, including from an adjacent level.

## Controls

Select any piece and open **Move by level** to choose a destination. The list includes captures and all reachable levels. Rooks travel straight up or down, bishops follow diagonals involving rank or file and height, and queens combine both. Kings can step to any neighbouring cube. Knights can jump one or two levels as part of their 2–1–0 leap.

Pawns can step one empty square forwards, left, right, up or down. They can advance two clear ranks on their first move and capture diagonally forwards. Select a piece and use the ↑ or ↓ move buttons for a legal move directly between adjacent levels. In Empire, the starting ranks fill every level, so advance a pawn into open space first.

Pieces march to their destinations. Each capture has its own close-up. The queen summons the surviving friendly knight closest to the target by straight-line distance in board squares across all levels. The knight returns to its square without spending a turn. If none survive, a royal guard appears for the scene only.

The marshals collect the fallen piece on its level. Press Space during a move or click Skip animation to finish it immediately. After a capture the camera returns to your previous view.

- Left-click a piece, then a highlighted cube.
- Right-click anywhere to cancel selection.
- Drag to orbit; mouse wheel to zoom.
- Use the numbered level buttons to focus the camera on a layer.
- On a touchpad, tap a piece and then a highlighted destination. Click-drag to orbit, Shift-drag to pan and scroll with two fingers to zoom. Tap Cancel to clear a selection.
- Use `[` and `]` or the ‹ › buttons to browse your pieces. Press Enter or tap Select, browse legal destinations the same way, then press Enter or tap Move. Space also confirms and Escape cancels.
- Arrow keys move the gold cursor by file and rank. Up increases the rank regardless of camera angle. Use 1–8 or Page Up and Page Down to change levels.
- W/A/S/D orbit the camera, Shift + arrows pan, + and − zoom, and Home restores the opening view.

Both modes include animated captures and stretcher-bearing marshals.


## Regression checks

Run `node tests/match.cjs` from the repository root. The test uses the bundled Three.js with a simulated DOM and clock. It exercises movement, scoring, independent hint cooldowns, map play, six duel paths, royal succession, cross-level check and en passant. Check rendering and audio separately in a browser.
