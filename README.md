# The Unknown World — website integration

This folder contains the first playable chapter of **The Unknown World**, integrated into the existing website by the `Travel & Explore the World` portal.

## Deploy it

Keep the updated homepage and this folder beside one another at the same published site root:

```text
site-root/
├── index.html
└── unknown-world/
    ├── world.html
    ├── src/
    │   ├── main.js
    │   └── world.css
    └── public/
        ├── items/
        └── scenes/
```

Upload the complete structure to the same GitHub Pages, Netlify or other static-hosting deployment. The portal opens `unknown-world/world.html` in a same-origin full-screen frame; the game exit button returns to the homepage. Do not move `unknown-world/` into a different directory unless you also update the relative paths in the homepage and game files.

Serve the site over HTTPS or through a local web server. Opening the game directly as a `file://` URL is not supported because it loads JavaScript modules. No build step is required: the game uses browser-native JavaScript modules and imports Three.js r180 from jsDelivr.

## First chapter: The Silent Library

The first chapter is a playable, single-player exploration slice in the Forgotten Realm. It includes:

- a third-person 3D library environment, player movement and camera controls;
- an opening quest with three main clues and three optional discoveries;
- the Echo Keeper NPC, a quest key and an interactable sealed passage;
- a key-gated hidden archive and a short illustrated story revelation;
- an inventory, journal, floor map, explorer rank and progression values;
- desktop and touch controls, graphics quality settings and local save/continue.

Only the Forgotten Realm / Silent Library is playable in this build. The other four regions are shown as future frontiers in the homepage portal; they are not represented as finished or accessible content.

## Controls

**Desktop:** WASD or arrow keys to move, drag the mouse over the 3D view to look, E to interact, J for Journal, I for Inventory, M for Map and Escape to close a panel or dialog.

**Mobile:** use the on-screen joystick to move, drag the right side of the scene to look, and tap the interaction button when a prompt appears. Landscape is recommended. The game offers a portrait-mode override when orientation locking is unavailable.

## Saves and account integration

Progress is stored locally in the current browser using `localStorage` under `unknownWorld.silentLibrary.v1`; graphics and hint preferences use `unknownWorld.settings.v1`. Continue works on the same browser/device. Clearing that browser's site data removes the local save. There is no cloud save or cross-device sync in this first slice.

The supplied homepage's Firebase code is the Community Wall's separate anonymous-auth application. This game has deliberately not been connected to it as a player account or given guessed Firestore write permissions. Before enabling cloud saves or shared community events, connect the game's player identity to the site's actual authenticated account flow, then add and test per-user Firestore rules and server-side validation for progression and global milestones.

## Runtime and performance

A modern browser with WebGL2 support is required. The game offers Low, Medium and High rendering settings and reduces antialiasing / pixel ratio on touch devices and lower-memory devices. Three.js is loaded from jsDelivr, fonts from Google Fonts, and the transparent item icon artwork from Game-icons.net. The project includes original local transparent SVG fallbacks for all item icon categories, so the inventory does not rely on the remote icon request succeeding; the Three.js module itself still requires a network connection in this version.

## Project files

- `world.html` — full-screen game shell and accessible interface structure.
- `src/main.js` — 3D scene, interaction logic, quest flow, progression and local saves.
- `src/world.css` — game-only responsive visual system.
- `public/items/` — original transparent SVG fallback item illustrations.
- `public/scenes/first-memory.svg` — original illustrated story scene.
- `ROADMAP.md` — longer-term world and release plan.
- `CREDITS.md` — third-party asset and library attribution.
