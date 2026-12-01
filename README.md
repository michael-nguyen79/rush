# Rush Hour (the puzzle)

This repo contains a bunch of stuff related to [Rush Hour](https://en.wikipedia.org/wiki/Rush_Hour_(puzzle)), a sliding block puzzle. You may also know this game from one of its iOS implementations, such as [Unblock Me](https://itunes.apple.com/us/app/unblock-me/id315019111?mt=8).

### Read the Article

https://www.michaelfogleman.com/rush/

### Play Online

https://www.michaelfogleman.com/static/rush/

### Build the static player

Use Node 22 or later. The static player builds and runs the checks with the Node standard library.

```sh
npm test
npm run build
```

Serve `dist/` over HTTP and open its `index.html`. The same files work under `/releases/<release-id>/`, including the local puzzle pack and browser libraries. The build copies the player, puzzle pack, and license notices into `dist/`.

Random selects from 100 included puzzles and updates the shareable `#board/moves` URL. The pack spans 2 to 18 minimum moves. Each slide costs one move at any distance. `npm run generate:puzzles` regenerates the pack offline with a fixed seed. `npm test` confirms each minimum against the browser’s board model.

### Overview

The Go code can solve puzzles, render puzzles to PNG, generate puzzles, and more.

The C++ code "solves" the entire game - identifying all "interesting" puzzles that are possible. Read the article for more information. A database of puzzles is available.

The JavaScript code is for the online player.

![51](https://www.michaelfogleman.com/static/rush/puzzle51.png)

## Funny Games release channel

The `R2 release` workflow checks and builds the game once, freezes its exact release prefix, smoke-tests an object-store-style server, and uploads the artifact. Only a trusted default-branch push publishes to the game-specific R2 bucket. Production AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY secrets are environment-scoped to one bucket. Uploads do not automatically promote the portal catalog; review and pin the ready receipt in the control repository. Complete versioned entrypoints end in `index.html`; old releases are retained for rollback and installed PWAs.
