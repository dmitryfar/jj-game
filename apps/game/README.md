This app now hosts both the Phaser `game` and the React `controller`.

- Game entry: /game (or /game.html)
- Controller entry: /controller (or /controller.html)

Run dev server:

```bash
npm run dev:game
# or
npm run dev:controller
```

The Vite config includes a small middleware to rewrite `/game` and `/controller` to their HTML entries during development.
