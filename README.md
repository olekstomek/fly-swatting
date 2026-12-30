# SWAT! (KLAP!) – a fly swatting game

A browser arcade game: flies walk across your monitor and your cursor is a swatter.
Plain HTML, CSS and JavaScript (ES modules), with no build step and no dependencies. All art is drawn on
a canvas and all sounds are synthesised with Web Audio, so there are no image or audio files.

The game is available in English and Polish. It follows the browser language and has an EN/PL switch in the menu.

## Running locally

ES modules do not work from `file://`, so any static server will do:

```sh
npm start        # http://localhost:8080
npm test         # rules, score storage, translations and bug movement (Node 22+)

npm install && npm run test:browser   # plays the real page in an installed Chrome
```

The game itself has no dependencies; `playwright-core` is used only by the browser tests.

## Game modes

- **Full game**: all rounds, one after another.
- **Quick game**: one round of the player's choice.
- **Daily challenge**: one 60 s round with a twist, such as only small flies or no light. It depends only on the date, so
  everybody gets the same one, and it changes at midnight. Results are kept for two weeks.

Each mode has its own rankings: the full and the quick game one for every round length (the quick game also for every
round), the daily challenge one for every day.

## Rules

| Round | Scene | What is new |
|---|---|---|
| 1 | Kitchen | flies only, nothing scares them; the golden fly |
| 2 | Desktop | striking near a fly scares it off for 1.2 to 4.5 s, then it lands again; the clock fly |
| 3 | Meadow | wasps, bees and ladybugs join in (negative points) |
| 4 | Server room | faster flies that flee a hovering swatter; the horsefly |
| 5 | Night | darkness, only the area around the swatter is lit |
| 6 | The queen | the boss: she takes many strikes, calls flies to help her, hides and raises a shield |

- Each round lasts 30 to 120 s, set by the player in 15 s steps (60 s by default).
- A fly is worth 10, 20 or 30 points depending on its size.
- Special bugs drop in every 7 to 12 s, one at a time:
  - golden fly: 100 points, quick, leaves after 7 s;
  - clock fly: 20 points and +5 s, leaves after 8 s;
  - horsefly: 80 points, but it takes two strikes. The first one brings no points and only knocks it into the air,
    though it counts as a fly for the multiplier and the streaks.
- Parcels appear every 11 to 16 s from round 2 on and stay for 6 s. Swatting one starts an upgrade at once and is never a miss:
  - honey (6 s): a puddle that attracts flies and traps them;
  - electric swatter (8 s): 30% bigger, and its edges catch flying bugs too;
  - spray (7 s): bugs move at less than half their speed.
- The queen needs one strike for every 5 s of the round length, so 12 in a 60 s round. Every second strike she calls three
  flies. Her fall gives 500 points, whatever else is under the swatter, and 10 more for every second left. It ends the round.
- The screen of the last round has two purple hideouts, placed at random. Strikes do not hurt the queen there. She likes to
  go to one, but has to leave it after 3 s and does not return on purpose for 4 s. Striking only her in a hideout is a miss.
- Outside the hideouts, a strike has a 35% chance to land on the queen's shield, which then stays up for 1.2 s. After that
  the next strike that reaches her outside a hideout always hurts. A strike on the shield is neither a hit nor a miss:
  it leaves both streaks as they were and does not count towards the accuracy. The round summary counts the strikes
  blocked each way.
- Several flies in one strike: the sum times the number of flies, up to ×5.
- Hitting a protected bug: penalty only, flies from the same strike do not count. The score can go below zero.
- Three strikes in a row with at least two flies each make a combo: bugs in that round speed up by 12% and you get extra time.
  The first combo in a round gives +15 s, the second +10 s, the third +5 s and every later one +3 s.
  A miss, a single fly or hitting a protected bug breaks the streak. The time penalty for idling does not.
- Three strikes in a row that hit no fly: −5 s. Swatting only a protected bug counts as a miss too.
- No strike for too long: −5 s, and the count starts again. The limit is 10 s in the Kitchen, 8 s on the Desktop and in
  the Meadow, 6 s in the Server room and 10 s at Night. The last 3 s are counted down on screen.
  Any strike resets it, but moving the torch does not.
- Only the middle of the swatter catches a flying bug.

The swatter strikes from the player's side or from inside the monitor. From inside, the bugs walk on the other side of the
glass, so the player sees their bellies and legs, and the swatter flies up from the scene behind them. The rules, the
scores and the rankings are the same.

Controls: left mouse button (or space) to swat, `P`/`Esc` pause, `M` swatter side, `S` sound.
On a touch screen a tap swats. At night a finger only moves the torch, and a double tap swats.
Achievements count over all games in the browser, whatever the nick. Five of them unlock another look of the swatter
(slipper, frying pan, newspaper, racket, golden); all looks hit the same area. The menu shows the progress.

Phones that support it (Chrome on Android does) vibrate on hits; the switch is in the menu and on the pause screen.

The menu ends with links to this repository and to its [issues](https://github.com/olekstomek/fly-swatting/issues), where
players can report problems. Both work for everybody only once the repository is public.

## Where things are

- `js/config.js`: numbers to tune (times, bug counts, special bugs, upgrades, the queen, swatter size, points, speeds)
- `js/i18n.js`: all visible text in both languages
- `js/modes.js`: game modes and daily challenges
- `js/rules.js`: scoring, combo, miss and idle penalties
- `js/world.js`: bug movement, startling, hits
- `js/scenes.js`, `js/swatter.js`, `js/fx.js`: drawing
- `js/bugs-art.js`, `js/bugs-belly.js`: bugs from above and from below, with common parts in `js/bugs-parts.js`
- `js/audio.js`: sound synthesis
- `js/achievements.js`: achievements and the swatters they unlock (no DOM)
- `js/haptics.js`: vibration patterns
- `js/upgrades-art.js`: parcels, upgrades, and the queen's hideouts, shield and health bar
- `js/touch.js`: double tap for the night round
- `js/store.js`: ranking, achievements and unfinished games in `localStorage` (key `klap.v2`; `klap.v1` holds scores from
  before the combo bonus started to shrink)
- `js/main.js`: game flow, controls, HUD and the picture on the screen
- `js/menu.js`: the menu with its settings, ranking, price list and achievements
- `js/label-art.js`: pictures on the menu and on the introduction to a round
- `js/app.js`: what the game and the menu share: saved data, settings, sound, texts

Adding `?debug` to the address exposes the game state in the console as `window.klap`.

## Deploying to GitHub Pages

The workflow in `.github/workflows/pages.yml` runs the tests and publishes the site after a push to `master`.
Deployment is skipped while the repository is private. Once it is public:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions**
2. **Actions → Tests and GitHub Pages → Run workflow**

The game will be at <https://olekstomek.github.io/fly-swatting/>.

## Licence

The code is under the [Apache License 2.0](LICENSE). You may use, change and share it, also commercially, as long as you
keep the licence and the [NOTICE](NOTICE) file, which names this repository as the source, and mark the files you changed.

The fonts have their own licence: Dela Gothic One and Barlow Semi Condensed, both under SIL OFL 1.1 (see `fonts/`).
