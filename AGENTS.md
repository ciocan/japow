# Working on Japow

A snowboarding game in the browser. The ride is written in Blood and compiled to WebAssembly, the page is TypeScript with React and WebGL2, and `live/` is a Rust server. [README.md](README.md) says where everything is and what each test is for.

- Read [CONTEXT.md](CONTEXT.md) before you name anything or write words that players see. It lists the word for each idea, and the ones to avoid.
- Read [docs/decisions.md](docs/decisions.md) before you change how something rides, looks or sounds. It may be that way on purpose.
- Read [live/PROTOCOL.md](live/PROTOCOL.md) before you touch anything that talks to the live server, on either side.

## After every change

Work through every line that fits what you changed. You are done when each has passed on the final version of the code, and you have said what you ran and what came out.

1. **Anything outside `live/`.** `bun fmt`, then `bun run verify`. That is types, lint, format and all the rides. While you work, `bun check`, `bun lint --max-warnings=0` and `bun test tests/<one>.test.ts` are faster.
2. **`game/`.** `bun run wasm` checks, tests and builds. Then step 1, because the rides use the new `src/engine/japow.wasm`. Commit that file together with its source.
   - If the ride should be the same, `bun tools/parity.ts old.wasm new.wasm` has to agree. Take the old one from git.
   - If the ride or the points change, ask whether to raise `SEASON` in `src/engine/board.ts`, which starts the leaderboard again.
3. **`live/`.** In that folder: `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test`. `bun run verify` runs none of these. If a message changes, `UPDATE=1 cargo test --test examples` and `bun fmt` write the examples again.
4. **Anything a player sees.** Look at it in a browser, at 390 x 844, at 844 x 390 and on a wide screen. `tools/browser/` has scripts for Playwright, and screenshots go in `tools/shots/`, which git ignores. Tests cannot see a wrong picture.
5. **A new mode, resort, page or button.** It has to show up in the stats, or `bun run stats` cannot say whether anybody uses it.
   - A mode: set `stats` in `RULES` in `src/engine/mode.ts` to `runs` if a fall ends it and to `rides` if only the player does. Only a test build gets `null`. If it does not start, step and end in `game.ts` like the others, call `counter.start`, `frame`, `end` and `quit` where it does.
   - A resort: it is counted once it is in `PLACES`. A page for reading: call `useVisit` and add its name to `PAGES` in `src/server/stats.ts`. A button: give it an ID and add that to `BUTTONS` in `src/engine/stats.ts`.
   - Something new to count: add it to `KNOWN` in `src/server/stats.ts`, and ask first if it says more about a player than the About page does. A new number goes at the end of `NUMBERS` and a new word at the end of `blobs`, because the rows that exist keep their columns.
   - Run `bun test tests/stats.test.ts`, and `tools/browser/stats.mjs` on a build.
6. **A bug.** Write the test that fails first.
7. **The docs.** Record choices in `docs/decisions.md`. Keep "Radu asked" for requests and "Agreed" for choices made together. Leave other choices unmarked. Correct README.md and CONTEXT.md where they no longer fit.

The rides use every core for up to a minute, and on a busy machine for longer. Run them alone, and only one agent at a time. A test that says `timed out` has shown nothing about the ride. Run its file by itself, and if it still runs out of time, report that. Leave the limits and the thresholds in the tests as they are, unless changing them is the task.

## What goes online

- Commit and push only when you are asked to, each time.
- **A push to `main` puts the site online within about a minute, and runs no tests.** Run `bun run verify` on exactly what you push.
- Apply a new file in `migrations/` with `bun run db:live` before the code that needs it is pushed.
- `live/` does not go online by a push. `live/deploy.sh` does that, on the server itself, and interrupts everybody who is riding. Ask first.
- The repository is public. Keep keys, account IDs, server addresses and private email addresses out of files and commits. Check `git config user.email` before the first commit.
- Commit subjects are a type and then what changed for the player or the developer, as in "feat: add East Mountain and its six lifts". `release-please-config.json` lists the types. release-please makes the version and the changelog from them, and leaves out a subject without a type.
- Merge a pull request with `gh pr merge --rebase`. A merge commit repeats its title, and release-please then lists the change twice.
- Merging the release pull request makes a tag and a GitHub release, and it is a push to `main` like any other. Merge it only when you are asked to.
- Changes in the tree that you did not make belong to somebody else. Leave them, keep them out of your commit, and mention them.
- For work beside another agent, use `git worktree add`. The dev server only runs on port 4173, so one worktree can run it at a time.

## What the code does not tell you

- **Blood is newer than your training.** Run `blood guide` and read the files next to the one you change. `package.blood` names the version to use.
- **The server rides every ranked run again** on the same `japow.wasm`, and the result has to match exactly. So the ride may only depend on the recording. `g.rand()` decides things in the ride, and one more call for the looks of something changes every run after it.
- **Some things are written twice and have to agree:**
  - the offsets in `src/engine/module.ts` and the ones in `game/frame.blood`
  - where the chairs are, in `Chairs` in `src/engine/lift.ts` and in `game/lift.blood`
  - the rules for names, in `src/engine/nickname.ts` and `live/src/nickname.rs`
- **Phones come first.** The game has to hold 60 frames a second on one. Numbers that change in every frame go straight to the page from `src/engine/`, and React only draws screens. What only a resort needs is loaded there, with `import()`, so that the main game does not download it.
- **A frame time from a machine without a graphics card means nothing.** Say so instead of reporting it.
- **Other websites are kept out by a default.** TanStack Start checks where a request comes from only while there is no `src/start.ts`. If you add one, put `createCsrfMiddleware` in it. A new server function needs a limit from `src/server/cloudflare.server.ts`, and one that keeps anything also needs a pass, which `holder` reads.
- **Turnstile lets a script through that drives a real browser.** Playwright got a pass on japow.run. The check stops programs that only send requests, so the limits still matter. On your own machine the page uses Turnstile's key for tests, which always passes.
- **Players are promised that no IP address is kept.** Names, addresses and places on the mountain stay out of logs, analytics and error messages. The About page says what is kept, so it changes when that does.
- **Generated files** are `src/routeTree.gen.ts`, `src/server/judge.wasm`, `src/engine/japow.wasm`, `public/resorts/*.bin`, `CHANGELOG.md` and `.release-please-manifest.json`. Change what makes them. release-please writes the last two, and the version in `package.json`. The maps come from `tools/resort/bake.ts`, and `docs/resorts/` says what we may do with each source.

## Words

Comments, docs, commit messages and everything on the screen are in short, plain sentences, without em dashes. A comment says why, or what a number means. Read the file around it and write the same way.

In a report, give what you measured, what missed its target, and what you could not test.
