# Skysong

A mobile rhythm game at [sounds.wbg.gg](https://sounds.wbg.gg). The band plays by itself, but the melody only sounds when you hit the notes. Every note you hit becomes a star, so a good run draws the tune in the sky. Combos bring in more of the band.

Besides taps and holds there are ribbons (trace a fast run with your finger), flicks (hit an arrow and swipe its way), duets (tap a counter-melody while holding), and a free solo in every song where any finger movement plays in key. Each world bends its track in its own way.

Scores, ranks, lifetime stats and settings are stored on the device in `localStorage`. There is no account or server.

Plain HTML, CSS and JavaScript with no dependencies. Installable, and fully playable offline.

| Path | What it does |
| --- | --- |
| `site/js/songs.js` | Songs in compact notation, the arranger, and the charter that turns melodies into tiles |
| `site/js/synth.js` | Every instrument and drum, rendered from maths. There are no audio files |
| `site/js/audio.js` | Mixer, scheduler and clock |
| `site/js/gfx.js` | WebGL 2 renderer: living backgrounds, notes, bloom |
| `site/js/game.js` | Rules, scoring and drawing of the playfield |
| `site/js/main.js` | Menus, settings, results, install |
| `build.mjs` | Regenerates `site/sw.js` (offline file list and version) |

Run locally: `python3 -m http.server -d site`, then open `http://localhost:8000`.

Publish: commit, then `./deploy.sh`. It pushes `main`, and pushes `site/` to `gh-pages`, which GitHub Pages serves.

Add a song: append an entry to `SONGS` with chords, a melody such as `F#5:1.5 E5:.5`, a groove and an instrument, plus `site/art/<id>.webp` (`hz` is the height of its horizon, from 0 to 1). Ribbons, flicks, duets and lanes are worked out from the melody; add a `solo: 1` section for a solo, and pick a track motion with `move`. Bars that don't add up throw an error.

Classical melodies are in the public domain. Neon Tide, Heatwave, Afterglow, Night Drive, Starfall and Skyline are original. Artwork was generated with Astra. Fonts: Unbounded and Outfit (SIL OFL).
