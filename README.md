# Cantores

Cantores is a calm, offline capable piano learning app that teaches beginner piano through Catholic sacred hymns.

**Live:** https://eokinyo.github.io/cantores/

## What it does

- **Seven public domain hymns:** O Sanctissima, Salve Regina, Tantum Ergo (Pange Lingua), Alma Redemptoris Mater, Veni Creator Spiritus, Adoro Te Devote and Silent Night.
- **Twelve guided five minute lessons**, from finding Middle C to playing Silent Night with both hands.
- **USB MIDI piano input** through the Web MIDI API (Chrome or Edge), with hot plug and sustain pedal support.
- **Microphone input** (YIN pitch detection) for phones and tablets on the music stand.
- **Wait Mode** (the music waits for the right key) and **Listen Mode** (a built in piano synth plays the phrase).
- Tempo from 40% to 100%, phrase looping, right hand, left hand or both hands, finger numbers 1 to 5 and optional note names.
- A grand staff and a C3 to G5 keyboard that fit phones, tablets and desktops.

No account, no server, no tracking. Progress (daily minutes, streak, completed lessons, accuracy) is stored only in the browser's localStorage.

## Repertoire sources

| Hymn | Source |
|---|---|
| O Sanctissima | Sicilian Mariners' Hymn (1794), as printed in Elias Howe, *Musician's Companion* (1842) |
| Salve Regina (simple tone) | *Liber Usualis* (1961) p. 279, GregoBase #2435 |
| Tantum Ergo / Pange Lingua | *Liber Usualis* (1961) p. 957, GregoBase #1310 |
| Alma Redemptoris Mater (simple tone) | *Liber Usualis* (1961) p. 277, GregoBase #1851 |
| Veni Creator Spiritus | *Liber Usualis* (1961) p. 885, GregoBase #2923 |
| Adoro Te Devote | *Liber Usualis* (1961) p. 1855, GregoBase #3020 |
| Silent Night | Franz Xaver Gruber (1818) |

Chant melodies are given in a simple quarter note pulse for beginners. Left hand parts are gentle bass or drone notes added for practice.

## Foundations

Until the Foundations path is complete, the app opens on Foundations. It has seven short Stage 0 lessons, seven public domain starter pieces (right hand, left hand, then hands together), and a simplified right hand O Sanctissima before the existing hymns.

Starter piece sources: Hot Cross Buns, https://en.wikipedia.org/wiki/Hot_cross_buns; Mary Had a Little Lamb, https://en.wikipedia.org/wiki/Mary_Had_a_Little_Lamb_%28song%29; Au clair de la lune, https://en.wikipedia.org/wiki/Au_Clair_de_la_Lune; Lightly Row, https://en.wikipedia.org/wiki/H%C3%A4nschen_klein; Ode to Joy, https://imslp.org/wiki/Symphony_No.9,_Op.125_(Beethoven,_Ludwig_van); Twinkle, Twinkle, Little Star, https://en.wikipedia.org/wiki/Twinkle,_Twinkle,_Little_Star; Amazing Grace, https://hymnary.org/tune/new_britain.

## Development

Plain ES modules, no build step and no runtime dependencies.

```sh
node tests/validate.mjs        # unit tests
python3 -m http.server 8000    # then open http://localhost:8000/
```

Pull requests run tests through `.github/workflows/ci.yml`. Pushing to `main` runs tests and deploys to GitHub Pages through `.github/workflows/pages.yml`.

## Licence

Code: MIT. The hymn melodies are in the public domain.
