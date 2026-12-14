# Living Chess III

A browser-based 8 × 8 × 8 chess prototype with animated, procedural 3D pieces.

## Run

Double-click `index.html` in a browser. Keep `engine.js`, `app.js` and `styles.css` beside it. The game runs offline without a server. Ivory moves first. No start command is needed.

Tap Map or press M to select pieces and destinations on an overhead board. Dots beside level numbers indicate legal destinations. If WebGL 2 is unavailable the map opens automatically and moves happen without 3D animations.

## Match types

Choose **New match** to switch formations. Reset match restarts the current formation.

- Classic starts all 32 pieces on level 1. Capture the opposing king to win.
- Empire starts 32 pieces on each of eight levels. Each side has one emperor on level 1 and seven vassal kings. Gold rings mark the emperor. All eight royals move like kings. If the emperor falls, the surviving king on the lowest current level succeeds, with ties decided by file A to H and then rank 1 to 8. Capture the last opposing royal to win.
- In Empire, press F or tap Solo to isolate one level. Choose other levels with 1–8 or the level buttons. Press F again or tap All to restore the full view. All levels remain in play.

## Controls

- Left-click a piece, then a highlighted cube.
- Right-click anywhere to cancel selection.
- Drag to orbit; mouse wheel to zoom.
- Use the numbered level buttons to focus the camera on a layer.
- On a touchpad, tap a piece and then a highlighted destination. Click-drag to orbit, Shift-drag to pan and scroll with two fingers to zoom. Tap Cancel to clear a selection.
- Use `[` and `]` or the ‹ › buttons to browse your pieces. Press Enter or tap Select, browse legal destinations the same way, then press Enter or tap Move. Space also confirms and Escape cancels.
- Arrow keys move the gold cursor by file and rank. Up increases the rank regardless of camera angle. Use 1–8 or Page Up and Page Down to change levels.
- W/A/S/D orbit the camera, Shift + arrows pan, + and − zoom, and Home restores the opening view.

Both modes include animated captures and stretcher-bearing marshals. Check, castling, pawn promotion and en passant are omitted.
