# Yule logs

Digital yule logs for a TV or any screen, served at https://yule.blocknothing.org/

Made with [Claude](https://claude.com).

| Page | Address | File |
| --- | --- | --- |
| Front page | `/` | `index.html`, with its pictures in `pictures/` |
| Brick fireplace | `/brick/` | `brick/index.html` |
| Linking cube fireplace | `/cubes/` | `cubes/index.html` |
| Magnet tile fireplace | `/tiles/` | `tiles/index.html` |

There is no build step and nothing loads from other sites. Each fire is one self-contained HTML file. The `*-card.jpg` files are the preview pictures shown when a link is shared.

To run the site locally, serve this folder: `python3 -m http.server`.

## Adding a log

Put it in its own folder as `<name>/index.html`, add a house for it to the front page, and add a row to the table above.

GitHub Pages publishes the root of the `main` branch on every push.

## License

Everything here is released under [CC0 1.0](LICENSE): use it for anything, no credit needed. The one exception is the Rubik typeface built into the front page (`index.html`), which keeps its own license, in `rubik-license.txt`.
