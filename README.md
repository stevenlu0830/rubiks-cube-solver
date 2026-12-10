# rubiks-cube-solver

A mobile web app for solving a 2x2, 3x3, 4x4 or 5x5 Rubik's cube, or a Pyraminx: paint a 3D puzzle to match yours, or scan it with your camera, then follow animated step-by-step solving instructions. After the first visit it works offline too.

Built with Vite, React and TypeScript.

## Getting started

Requires Node.js 20.19+ (CI uses Node 24).

```bash
npm install
npm run dev
```

## Scripts

| Command             | What it does                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm run dev`       | Start the dev server on this computer                                                                |
| `npm run dev:phone` | Same, but reachable from a phone on the same Wi-Fi, over https:// so the camera works (see below)    |
| `npm test`          | Run the tests once (`npm run test:watch` to re-run on save)                                          |
| `npm run test:slow` | Run the long checks too, e.g. solving 1,000 random puzzles of each kind (about a minute)             |
| `npm run test:e2e`  | Build, then test the whole app in real browsers posing as an iPhone and an Android phone (see below) |
| `npm run lint`      | Check the code for likely bugs with ESLint                                                           |
| `npm run format`    | Auto-format all files with Prettier                                                                  |
| `npm run build`     | Type-check and build the production site into `dist/`                                                |
| `npm run preview`   | Serve the built `dist/` locally                                                                      |

The tests that `npm test` runs are in [test/](test/), in the same folders as the code they check in [src/](src/) (e.g. [test/cube/moves.test.ts](test/cube/moves.test.ts) checks [src/cube/moves.ts](src/cube/moves.ts)). Helpers shared by several tests, such as the fake camera, are in [test/helpers/](test/helpers/).

## End-to-end tests

[Playwright](https://playwright.dev) tests in [e2e/](e2e/) tap and swipe the built app in Safari's engine (WebKit) posing as an iPhone, and Chrome's posing as an Android phone. For all four cubes and the Pyraminx: picking it, painting it, scanning it with a pretend camera, checking it, playing the solution, working offline, and automatic accessibility checks (including text contrast) in light and dark mode. Also the settings menu and the About window. The first time, download the browsers:

```bash
npx playwright install chromium webkit
```

These are copies of the browsers' engines, not real phones, so also try the app on a real phone (below).

## Trying it on a real phone

1. `npm run dev:phone`, then open the Network URL it prints (`https://192.168…`) on your phone (same Wi-Fi). Phones only let https:// pages use the camera, so this serves the app with a home-made security certificate, and the phone warns about it the first time. That's expected for your own computer: on iPhone tap **Show Details → visit this website**; on Android tap **Advanced → Proceed**.
2. Add `?fps` to the address to show the frame rate in the corner. It goes before any `#`: `https://192.168…:5173/?fps#/5x5` opens the 5x5 with it. Turns should stay near 60 fps (or 120 on some phones), and "slowest" should stay under about 20 ms. Try each puzzle, the 5x5 most of all (it has 98 pieces to draw, where a 3x3 has 26 and a Pyraminx 14): swiping the cube round, the turns while playing a solution, and the scan screen, which shows the camera and the 3D cube at once. On an older phone, also see how long a 5x5's first **Solve** says "Getting the solver ready" (see [Speed](#speed)).
3. Scan a real cube, a 2x2, 4x4 or 5x5 especially, or a Pyraminx, in the light you'd usually use it in (see [Scanning your cube](#scanning-your-cube)). Counting how many squares it gets wrong is the best test of the colour reading; adding `?scan-debug` records the photos so they can become tests.
4. On the published site, **Add to Home Screen** (iPhone, from the Share menu) or **Install app** (Android Chrome) to use it like an app. After the first visit it also works with no internet.

The ⓘ button opens a short **About** window: what the app does, what it's built with, and contact links. Fill those in, in [src/info/contacts.ts](src/info/contacts.ts); until then each shows "[placeholder]".

The ⚙ menu has **Letters on stickers** (W, Y, G, B, R, O, for telling colours apart; Y, G, B, R on a Pyraminx), on phones that can vibrate **Vibration**, and where there's a camera **Auto photo** (see below).

## The 2x2, 3x3, 4x4 and 5x5

The first page asks which puzzle you're solving. Each has its own page (`#/2x2`, `#/3x3`, `#/4x4`, `#/5x5` or `#/pyraminx` on the end of the address, so each can be bookmarked) and its own saved puzzle: a half-painted 3x3 waits, marked **In progress** on the first page, while you solve a 2x2. **‹ Cubes** goes back.

All four have the same features: tap colours onto the 3D cube or scan it, swipe to turn it round, **Undo** and **Reset**, then **Solve** and follow the moves step by step. Each cube's solver runs in the background (a Web Worker), so the page never freezes while it thinks. What differs:

|            | 3x3                                                                           | 2x2                                                                                                      | 4x4                                                                                                                                                                                                                       | 5x5                                                                                                                                                                                                                                                                    |
| ---------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Painting   | **Fill centres** paints the six centres: white on top, green in front         | No centres, so no Fill centres                                                                           | 96 squares, 16 of each colour. Its centres move, so no Fill centres                                                                                                                                                       | 150 squares, 25 of each colour. **Fill centres** paints the six centres, which never move, as on a 3x3                                                                                                                                                                 |
| Solver     | cubejs (Kociemba's two-phase method): at most 22 moves, after a one-off setup | Its own ([src/solver/twoByTwo.ts](src/solver/twoByTwo.ts)): always a shortest solution, at most 11 moves | Its own ([src/solver/fourByFour.ts](src/solver/fourByFour.ts)), the way most people solve one: centres, then edge pairs, then the rest like a 3x3 (with cubejs). About 80 moves, at most about 100, after a one-off setup | Its own ([src/solver/fiveByFive.ts](src/solver/fiveByFive.ts)), the 4x4's way: centres (both rings of squares round each fixed one), then edges (each edge's three pieces joined), then the rest like a 3x3. About 125 moves, at most about 150, after a one-off setup |
| Moves      | Face turns: R, U', F2…                                                        | Face turns                                                                                               | Also wide turns (Rw: a face and the layer behind it) and inner-layer turns (r: just the layer behind it)                                                                                                                  | Wide and inner-layer turns too, as on a 4x4, but never the middle layer, so its centres stay put                                                                                                                                                                       |
| Playing    | One run of steps                                                              | One run of steps                                                                                         | Four stages: Centres, Pair the edges, Parity fix (only when needed) and Finish like a 3x3. Play stops after each, at a checkpoint saying what your cube should look like by then                                          | The 4x4's four stages. The edges' checkpoint says which edge, if any, the parity fix is for                                                                                                                                                                            |
| Holding it | By its centres, which never move: which colour faces you, and which is on top | By the corner at the back, bottom left, which its solutions never move                                   | By how it looks: top, front and right just like the screen, and kept that way round, since nothing stays put until its centres are done                                                                                   | By its centres, as on a 3x3                                                                                                                                                                                                                                            |
| Scanning   | Names colours from each side's centre                                         | Learns its colours from its own photos (see below)                                                       | Learns its colours from its own photos too (see below)                                                                                                                                                                    | Learns its colours from its own photos, and names sides by their centres (see below)                                                                                                                                                                                   |

## The Pyraminx

A Pyraminx is a triangular pyramid: four faces of 9 triangles, in yellow, green, blue and red. Each of its four corners turns with the layer under it, and its tip also turns on its own. It has 14 pieces: 4 tips, 4 middle pieces (one under each tip, which only twist) and 6 edges. Its page (`#/pyraminx`) works like a cube's, with these differences:

- **Painting.** Tap triangles on the 3D Pyraminx. Swiping left or right turns it round its top corner; swiping up or down turns it over, so its bottom faces you. A map of all four faces sits in the corner, as a picture (tap the 3D one to paint). There's no **Fill centres**: its middle pieces twist, so no triangle stays put.
- **Checks.** 9 of each colour; tips and middle pieces whose colours a real one has (not mirror image); each of the 6 edges once; no edge flipped; and no two edges swapped, which a real Pyraminx can't do. Triangles to check are outlined in pink, in 3D and on the map.
- **Solver.** Its own ([src/solver/pyraminx.ts](src/solver/pyraminx.ts)), in its own worker: a table of how far each of the 933,120 positions of its edges and middles is from solved, so it always finds the shortest way to solve those (at most 11 moves), then at most 4 tip turns. At most 15 moves, about 10 on average.
- **Moves.** U, L, R and B turn a corner with its layer, a third of a turn; u, l, r and b turn just its tip. ' means anticlockwise, as if looking straight at that corner. Each step says it in words too ("Turn the top corner clockwise (front stickers move left)"), with an arrow, and the corner's part of each face outlined on the map.
- **Holding it.** By its corners, which turn but never move from their places: "Hold your Pyraminx with yellow on the bottom and green facing you". The corner with no yellow goes on top, and the one with no green at the back.
- **Scanning.** See [A Pyraminx](#a-pyraminx) below.

## Scanning your cube

**Scan** (next to Solve) reads your cube with the camera instead of tapping in every square:

1. Hold one side of your cube up to the grid. Dots show the colours it reads, live, with a warning if it's too dark, there's shine on the stickers, or the phone is moving. Hold still for about half a second: the grid turns green and the photo takes itself. You can also tap **Take photo** any time, or switch **Auto photo** off in the ⚙ menu to only use the button. The colours appear on the photo and on the 3D cube. Squares it's unsure of get a dashed yellow ring; tap any square to pick its colour yourself, or tap **Retake**.
2. Tap **Next side**. The 3D cube turns to the next side, and the app says how to turn yours to match, e.g. "Turn your cube to the left, so its right side faces you". All six sides take five turns. You can also swipe the 3D cube to any side yourself.
3. After the sixth side, tap **Done**, check the cube, fix any square by tapping it, and tap **Solve**.

What helps it read your cube right:

- **9 of each colour** (4 on a 2x2, 16 on a 4x4, 25 on a 5x5). After each photo the app shares the colours out over every side scanned so far, so no colour gets more squares than a real cube has. That sorts out most red/orange and white/yellow mix-ups, and can change squares on earlier sides, but never ones you picked yourself.
- **A side scanned twice.** If a photo looks like a side you've already scanned, it says so: your real cube was probably turned differently from the 3D one. Auto photo won't take one; it waits until you've turned your cube.
- **A side held turned.** If a side was photographed a quarter or half turn round, every colour is right but the pieces don't fit together. Once all six sides are in, the app tries every way of turning each photo round (4,096 ways) and, if one fixes the cube, says e.g. "The blue side looks turned. Fix it?"
- **Light.** Daylight from a window is best. Tilt the cube a little if there's shine on the stickers. On phones that allow it (Android Chrome), a torch button in the corner of the camera's view switches the phone's light on.
- **Auto photo** only takes a side's first photo, and only when the grid sees black (or a dark gap) round each sticker, so it won't take a photo of the table. Retakes are always by button.

With a laptop's camera, which faces you, the picture is shown like a mirror so the cube moves the way your hand does, and the instructions say which side to turn towards the camera, e.g. "Turn your cube to the left, so the side on your left faces the camera".

Screen readers hear the colours each photo read, row by row, then what to do next. With **Letters on stickers** on, the dots show letters too.

The camera switches off when you tap **Done** or switch to another app.

To collect test data from real photos, add `?scan-debug` to the address: see [test/scan/test-photos/README.md](test/scan/test-photos/README.md).

### A 2x2, with no centres

A 3x3's centres never move and are all different colours, so the app learns from them what each colour looks like in your light. A 2x2 has none, so:

- **It learns its colours from your photos.** The first sides are named from typical camera colours. Once three sides are in, it works out what each colour looks like in your light from the squares given that colour, and names every square again. So in warm or dim light the first side's dots may be less sure than on a 3x3, and get better as you go.
- **Red/orange mix-ups are settled by the check before solving.** Red and orange are the colours most often confused. Once all six sides are in, if the colours couldn't be a real cube, the app tries switching up to 12 squares to their second-choice colour (4,096 ways): first those on pieces that can't exist (a corner with both red and orange, say) or appear twice, then its closest calls. It keeps the switch that fits the photos best, if there's one clear winner. A side held turned is looked for first. Switched squares keep their dashed ring, so you can check them.
- **Sides are named by where they are** on the 3D cube, since there's no centre colour to name them by: "The left side looks turned. Fix it?" A side scanned twice is spotted by comparing all four squares, with the photo turned each of the 4 ways. About 1 in 60 scrambled 2x2s really has two sides that look alike, so it says "This looks like the left side, which you've already scanned. If it is, …". With a laptop's camera, "left" means left on the screen, which is the other way round from the cube in your hand; **Fix it** works either way.
- Screen readers name its squares top left, top right, bottom left and bottom right.

### A 4x4

A 4x4 has centres, but they move, so nothing says which colour is which side. It's scanned like a 2x2, with these differences:

- **It learns its colours from the first side.** One side's 16 squares are plenty to learn from, more than three sides of a 2x2.
- **More close calls to settle.** It has 96 squares, 32 of them red or orange, so the check before solving tries up to 14 squares (16,384 ways). It only keeps a switch that puts right every piece that can't exist or appears twice. When more squares are on such pieces than it can try, too much is wrong to guess, and it leaves the cube for you to fix.
- **Centres are the hardest to check.** Its 24 centre squares belong to no corner or edge piece, so only the 16-of-each count shows when one is wrong. If one red centre is read as orange, the count gives it away, and the app switches the centre that looks most like red. But a red centre read as orange and an orange one read as red leave the count right, and nothing can tell. Squares it was unsure of keep their dashed ring, so check those before solving; the "Centres done" checkpoint while solving would catch it too.
- Sides are named by where they are on the 3D cube, as on a 2x2, and screen readers name its squares by row and column: "row 2, column 3".

### A 5x5

A 5x5's middle centre squares never move, like a 3x3's, so its sides are named by their centre colour ("The green side looks turned. Fix it?"), and a side scanned twice is spotted by its centre. Otherwise it's scanned like a 4x4:

- **Hold it straight.** Its squares are smaller in the picture, so a cube held more than about 4° crooked can put the middle of a corner square over its neighbour. The live dots show when it's lined up.
- **It learns its colours from every square, not just the centres.** One centre of each colour, perhaps in shadow, is a poor guide next to 25 squares. The centres themselves are named again from what it learns, so warm light, which can make a white centre and a yellow one look like each other, can't swap them.
- **Close calls are settled as on a 4x4,** trying up to 14 squares: first those on corners, middle edge pieces and outer edge pieces that can't exist or appear twice. Its 48 squares round the centres are in two rings (diagonally next to a centre, and right beside one), and each ring needs 4 of each colour, which says when one of those is wrong. With 150 squares there's more often a second way that passes the check, so it only switches squares when one way fits the photos clearly better than any other.
- **Two squares in the same ring read the wrong way round can't be told,** like a 4x4's centres. They keep their dashed ring, so check those before solving; the "Centres done" checkpoint while solving would catch it too.
- Screen readers name its squares by row and column, as on a 4x4.

### A Pyraminx

A Pyraminx is scanned like a 4x4, through a triangle instead of a grid:

- **Hold any side up with a corner on top,** so it fills the triangle, which is split into 9 like the side. Each triangle's colour is read near its middle, away from the black plastic.
- **Four sides, three turns.** The app says how to turn it: to the left, to the left again, then over, so its bottom side faces you, with the corner that was at the back on top.
- **It learns its 4 colours from every triangle,** and shares them out so each gets exactly 9.
- **A side held turned.** A side photographed a third of a turn round is found by trying every way of turning each photo (81 ways), as on a cube.
- **Close calls are settled by the Pyraminx's own checks,** trying up to 12 triangles: first those on pieces that can't exist (a tip whose colours aren't its middle piece's, say), then its closest calls. It only switches triangles when one way fits the photos clearly best, and switched triangles keep their dashed ring.
- Sides are named by where they are on the 3D Pyraminx ("left", "right", "bottom"). A side scanned twice is spotted by comparing all 9 triangles, with the photo turned each of the 3 ways.
- Screen readers name its triangles "top", then by row: "row 2, triangle 1".

## Speed

Each puzzle's solver builds its lookup tables once per visit, in the background, from the moment its page opens. You're usually still painting or scanning when it finishes. If you tap **Solve** before then, it says "Getting the solver ready (only needed once)…". Measured on a Mac, with Chrome also slowed down 4 and 6 times as a stand-in for a mid-range and a low-end phone:

| Setup          | 2x2    | 3x3   | 4x4   | 5x5   | Pyraminx |
| -------------- | ------ | ----- | ----- | ----- | -------- |
| Mac            | 0.03 s | 0.7 s | 0.8 s | 1.0 s | 0.06 s   |
| 4 times slower | 0.1 s  | 2.9 s | 3.5 s | 4.0 s | 0.23 s   |
| 6 times slower | 0.15 s | 4.3 s | 5.2 s | 5.9 s | 0.35 s   |

Most of a 4x4's or 5x5's setup is the 3x3 solver's (cubejs), which they use to finish. The rest is their own centre tables: one ring of centre squares on a 4x4, two on a 5x5. Building those keeps each pattern it finds as it is, rather than working it out again from its number, which made them about a fifth quicker: slowed down 6 times, a 5x5's setup went from 6.7 s to 5.9 s, and a 4x4's from 5.5 s to 5.2 s.

A Pyraminx's setup is one table of 933,120 positions, about 2½ times a 2x2's work, and still quick enough to be ready before anyone has painted a face.

While a 5x5 turns, each frame draws 248 objects (61,500 triangles), where a 4x4 draws 152 (35,000), a 3x3 80 (17,000) and a Pyraminx only 51 (fewer than 1,000): still light work for a phone's graphics chip. Slowed down 4 or 6 times, a 5x5 held the page up no more than a 2x2 did: now and then, on every cube and at every speed, one frame took 50 to 80 ms, and that didn't get worse when slowed down, so it's the test browser rather than the app. These measurements draw without a graphics chip, though, so only a real phone shows its frame rate: add `?fps` (see [Trying it on a real phone](#trying-it-on-a-real-phone)).

## Deployment

Every push to `main` runs [.github/workflows/deploy.yml](.github/workflows/deploy.yml): lint, format check, tests, build, end-to-end tests, then publish to GitHub Pages at `https://stevenlu0830.github.io/rubiks-cube-solver/`.

One-time setup: in the GitHub repo, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
