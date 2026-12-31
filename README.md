![Chess Imperium](./chess-imperium.png)

> **The ideal game takes five minutes to explain, a lifetime to master and never interferes with a good conversation.**

**Chess Imperium** is an offline 3D chess game played across one to eight stacked boards. Start with a classic army of 16 or command up to 128 pieces per side in Empire mode.

## Run

Double-click `index.html` in a browser. Keep the whole game folder together, including `audio/`, the JavaScript and CSS files, `dominion.png` and `chess-imperium.png`. The game runs offline.

The title theme starts with the banner and continues into the War Room after ten seconds. **Skip intro** takes you straight there. If your browser blocks autoplay, select **Play music**.

## The Road to Dominion

Visit the **Royal Armoury** to name your monarch and house, choose a title and design your coat of arms. You can also take the field immediately as King Alaric of House Ashford. Your royal title is separate from the military rank you earn.

Choose **Campaign** or select a numbered castle. Fight as Ivory against ten increasingly difficult opponents. Winning a territory for the first time earns 100 XP and opens the next encounter. Conquered lands fly your colours. Select an earlier castle to fight again. A loss or draw leaves your previous victories intact.

| Chapter | Boards | Sets | Opponent |
|---|---:|---:|---|
| The Village Tournament | 1 | 1 | Squire |
| The Border Rebellion | 2 | 1 | Squire |
| The Twin Kingdoms | 2 | 2 | Knight |
| The Siege of Blackwater | 3 | 2 | Knight |
| The War of Three Crowns | 3 | 3 | Knight |
| The Northern Crusade | 4 | 2 | General |
| The Five Realms | 5 | 3 | General |
| The Emperor’s Gambit | 6 | 3 | General |
| The Seven Kingdoms | 7 | 7 | Emperor |
| The Imperial Conquest | 8 | 8 | Emperor |

Rise from Squire through Knight, Baron, Earl, Duke and King to Emperor. Earn medals and unlock banners, crowns and armour. All equipment is cosmetic. **Hall of Records** lists results and casualties. **The Imperial Academy** offers four short interactive lessons. **Settings** controls sound, camera tracking, shadows, animation speed and the jester.

For a custom match, choose **Skirmish**. Set the boards, piece sets, opponent and army, then select **Enter the Imperium**. Ivory moves first.

## Opponents

Play with another person on the same device or face the computer as either army. Squire occasionally chooses a random legal move. Knight favours material and promotions. General weighs threats, exposed pieces and immediate mates. Emperor also compares a shortlist of moves against likely replies. All computer players promote to queen.

## Saving a game

Each campaign encounter and the skirmish have separate autosaves. Use **Save & exit**, then select the same castle or **Skirmish** to resume. Starting a new skirmish replaces its save immediately. Campaign undo is available until the result is recorded. Choosing Menu, Save or Save & exit during an animation finishes the move first.

Use **Download encounter** at a castle or **Download save** in Skirmish to keep the current match. Open a downloaded JSON file with **Skirmish → Load save file**. Campaign saves require the corresponding territory to be unlocked. Your dynasty, medals, conquests and records belong to the current browser profile. Clearing browser data can remove them. A downloaded match contains only that battle.

## Bloodlines & Crowns

Open **Court** to inspect both family trees, the reigning monarchs and the current line of succession. The trees tell the story of two fictional dynasties. A king keeps his name, colours and standard as he moves. His place in the succession depends on his position. A red Court button warns that an Emperor is under attack and his heir could be lost with him.

The court manuscript follows every recorded capture, including surrendered heirs. Soldiers are identified by their starting square and level. The greatest executioner has taken the most pieces. The most valuable piece earns the material value of its captures, the increase in value from promotion and 18 points for delivering mate. Reigns count individual turns on the throne. Tied honours are shared.

After checkmate the victors parade past the kneeling defeated army. The manuscript opens automatically at the end of a game. **Replay battle** returns to the manuscript afterwards. **Rematch** starts again with the same layout, opponent and colours. Download a save before replacing a battle you want to keep. **Campaign map** takes you to the next challenge.

## History and replay

Open **History & stats** to compare the armies and review each move with its board levels. Replay one move, the whole sequence or just the captures. **End replay** restores the live position and camera. The computer waits while you review the game.

Leave **Allow undo** checked during setup to take back a move from the history panel. Against the computer this also takes back its reply. Undo removes those moves from the record and updates the autosave. New saves include the history. For older saves the record begins when you resume.

## Battlefield

The strength bar compares remaining material. Pawns count 1, knights 3, bishops 4, rooks 5, queens 10 and royals 18. Select a threatened soldier in the list to see its moves. Blue rings mark the previous move across levels. Hover over a destination to preview the piece. **Follow computer moves** tracks the action during computer turns and replays, then restores your view.

Use the **Animation speed** slider for half speed, normal, 2×, 4× or Instant. The browser remembers the speed and tracking preferences.

Open **Battlefield** to see each level. The panel steps aside during animations and reopens afterwards. Ivory and coral squares show the two armies, gold marks emperors and green marks destinations. Select a miniature to focus its level. Enemy threats appear in red across the overview and on the active board. Move paths connect the selected piece to its destinations. Browse with the bracket keys to isolate a path.

Adjust opacity separately for each level, or increase spacing to spread the boards apart. **Restore default view** resets spacing, opacity, camera and overlays.

Tap Map or press M to select pieces and destinations on an overhead board. Dots beside level numbers indicate legal destinations. Choose **3D** or press M to return to your previous 3D view. On a multilevel board, choose **All** or press F to close the map and show every level. During a move, your view choice takes effect when the animation finishes.

If WebGL 2 is unavailable, the game automatically draws the same 3D models and animations in software. Lighting is simpler and a full Empire board can run more slowly. In a short window, scroll the numbered levels above the two view buttons.

## Match types

Choose **Boards** and **Piece sets** before starting a new match. Gold numbers preview the occupied boards. Each set adds 16 pieces per side. One set starts on board 1. Multiple sets span the first and last boards at equal intervals when possible. Otherwise they repeat at equal intervals starting on board 1. The menu excludes uneven arrangements.

| Boards | Available sets |
|---|---|
| 1 | 1 |
| 2 | 1, 2 |
| 3 | 1, 2, 3 |
| 4 | 1, 2, 4 |
| 5 | 1, 2, 3, 5 |
| 6 | 1, 2, 3, 6 |
| 7 | 1, 2, 3, 4, 7 |
| 8 | 1, 2, 4, 8 |

Two sets on eight boards start on 1 and 8. Three sets on six boards start on 1, 3 and 5. All empty boards are playable.

- Classic starts all 32 pieces on level 1. Checkmate the opposing king to win.
- Empire uses multiple sets. Each side has one Emperor on level 1 and a vassal king for each additional set. Gold rings mark the Emperor. Vassals stand in order of their current level, lowest first, then file A to H and rank 1 to 8.
- Capture the Emperor and the first vassal in line surrenders with him, even across levels. If that leaves no royals, the capture immediately wins by checkmate. Otherwise the next surviving vassal becomes Emperor. Capturing a vassal directly removes only that king.
- On multilevel boards, press F or tap Solo to isolate one level. Choose other levels with 1–8 or the level buttons. Press F again or tap All to restore the full view. All levels remain in play.

## Royal protection and special moves

Each side gains protection independently. In Classic the king is protected from the opening move. In Empire, royals can move into danger and be captured until only one remains on their side. The last emperor is protected immediately, even when the other side still has multiple royals.

An attack on a protected royal is check. Only moves that leave that royal safe are legal. Threats count across every level, including hidden ones. With no legal reply, check is checkmate. A side with no legal moves and no check draws by stalemate.

- **Castling** works on each starting plane. Select a royal on file E and move to C or G. The rook moves to D or F respectively. Both pieces must be unmoved, all intervening squares empty, and the royal’s starting, crossing and landing squares safe. These castling restrictions also apply to capturable royals.
- **Promotion** is compulsory on the opposing back rank on any level. Choose a queen, rook, bishop or knight before the next turn.
- **En passant** lasts only for the immediate reply to a two-rank pawn advance. A pawn that attacks the skipped square can land there and remove the advancing pawn, including from an adjacent level.

## Controls

Select any piece and open **Move by level** to choose a destination. The list includes captures and all reachable levels. Rooks travel straight up or down, bishops follow diagonals involving rank or file and height, and queens combine both. Kings can step to any neighbouring cube. Knights can jump one or two levels as part of their 2–1–0 leap.

Pawns can step one empty square forwards, left, right, up or down. They can advance two clear ranks on their first move and capture diagonally forwards. Select a piece and use the ↑ or ↓ move buttons for a legal move directly between adjacent levels. If every level starts occupied, advance a pawn into open space first.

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

## Spectacle and sound

Leave the 3D board idle for a few seconds and Pretty Polly may fly in to inspect a rook. **Battlefield → Pretty Polly!** invites him back. His advice appears as text and uses a local English speech voice when available. In Map view or with reduced motion, he gives his verdict without flying in. Disable **Polly, court jester and idle antics** in War Room settings for a quieter court.

The opening theme crossfades into the orchestral score over four seconds when you start or resume a match, or as the theme ends. A more urgent orchestral passage accompanies captures, check and the closing stages of battle.

Each piece has two randomly chosen attack sequences. Watch for the pawn's spinning sword, the rook's barrage and the bishop's circle of lightning. As casualties mount, the marshals slow down and eventually need a breather before they can carry the stretcher away.

Watch for a desperate escape, a victory salute, a dislodged imperial crown or a dispute between stretcher bearers. Imperial succession brings a coronation. A local English speech voice can announce the rulers by name. When unavailable, the recorded herald accompanies the named caption. Space or **Skip animation** finishes the current move without changing the outcome.

Open **Sound settings** on the opening screen or **Sound** during play. Adjust the orchestra, battlefield effects and royal herald independently. Set a slider to zero to mute that channel. Herald captions have their own switch. This browser remembers your preferences across matches.
