# Megabase Maker

A website that generates huge Minecraft mega bases and saves them as Litematica (`.litematic`) or WorldEdit (`.schem`) schematics.

- **Mega bases**: every base is built around a great storage hall with sorter-ready chest walls and an empty sorter room below. Districts, walls, towers and farms surround the hall.
- **Concepts**: Hollowcrest (fantasy, cliff), Willowmere (organic, lake) and Meridian Works (industrial, hills). You can also mix your own from 5 styles, 5 places to build and 3 sizes (Medium under 100k blocks, Large 100k–300k, Massive 300k–1M+).
- **3D preview**: look through every level before you export, with one-click cut-away views and a district guide.
- **Extras**: a shape maker (spheres, domes, towers…), a pixel-art maker, and a viewer/converter for existing `.litematic`, `.schem` and structure `.nbt` files.

## Running it

It is a static site with no build step. Serve the folder with any static web server, then open it in a browser:

```
python -m http.server 8000
```

Then go to http://localhost:8000. Opening `index.html` straight from disk also works, but the generator then runs on the page instead of in a background worker, so the page may pause while a large base builds.

## Files

- `index.html`, `css/style.css`: the page
- `js/app.js`: page logic
- `js/megabase.js`, `js/composer.js`, `js/rooms.js`, `js/kit.js`, `js/terrain.js`, `js/styles.js`: the mega base generator
- `js/worker.js`: runs the generator in the background
- `js/viewer.js`, `js/textures.js`, `js/blocks.js`: the 3D preview and block data
- `js/formats.js`, `js/grid.js`: schematic reading and writing
- `js/tools.js`: shapes and pixel art

Not an official Minecraft product.
