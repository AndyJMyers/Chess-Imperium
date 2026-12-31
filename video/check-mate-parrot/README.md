# Check Mate Parrot

*A Chess Imperium / 32 Visualisations Production*

Both versions run for 4 minutes 30 seconds. The MP4 exports stay local. Git LFS stores the original WAV. Run `git lfs pull` after cloning if you have only the audio pointer file.

Andy J Myers directed the artwork, ChatGPT contributed lyrics, Suno provided music and vocals, and Codex created the video and animation.

## Rebuild on Windows

Use Python 3, OpenGL 3.3, the Windows fonts referenced in `movie.py`, and FFmpeg with NVIDIA H.264 NVENC support. From this folder, run `python -m pip install numpy Pillow moderngl`.

Run `python movie.py test` or `python movie.py portrait test` to preview key frames. Omit `test` to replace the corresponding MP4. The lyric timings in `parrot_cues.txt` are in seconds.
