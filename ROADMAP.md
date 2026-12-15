# The Unknown World — content and production roadmap

## Direction

The game is designed as an open-ended, long-running exploration RPG. Its format combines a walkable 3D world, illustrated 2D story moments, a persistent journal, evolving discoveries and optional community-wide investigations. The player journey is single-player; future community systems are asynchronous, so participants do not need to be online at the same time.

The content model is hybrid: substantial chapter / region expansions supported by smaller additions between them. No fixed release cadence is promised by this prototype.

## Current playable foundation

**The Forgotten Realm — The Silent Library** is the initial vertical slice. It establishes the third-person camera and movement, environmental interaction, data-driven item definitions, the first quest chain, NPC dialogue, journal, inventory, map, local save format, optional finds, a hidden room and the opening mystery around Veyra.

The first chapter's revelation is a story milestone, not an ending to the overall world.

## World frontiers

1. **The Forgotten Realm** — launch region. Ancient libraries, abandoned settlements, ruins and the first evidence that world history has been fragmented.
2. **The Verdant Expanse** — a forest region with hidden settlements, living paths, creatures and guardians.
3. **The Frozen Dominion** — buried temples, frozen settlements and records from expeditions that never returned.
4. **The Celestial Frontier** — floating islands, sky routes and civilizations that recorded the stars differently.
5. **The Unwritten Void** — a stranger realm in which familiar geography and rules no longer behave reliably.

Only the first location is implemented as playable content at this stage. The remaining names and descriptions are the current creative direction, not finished levels.

## Next production phases

### 1. Identity and resilient saves

Integrate the game with the website's actual authenticated player identity. Establish per-user save documents, rules that prevent one player from editing another player's data, schema versioning, migration tests, server-validated quest rewards and safe offline reconciliation. Preserve local checkpoints as a recovery path.

### 2. Shared archive investigations

Add an asynchronous community archive in which validated discoveries contribute to shared milestones. Use server-side aggregation / atomic milestone handling, rate limits and audit-friendly event records. Avoid accepting client-submitted totals as authoritative. Add contributor records and rewards only after anti-abuse validation is in place.

### 3. Region and chapter framework

Move authored quests, dialogue, item definitions and discovery records into versioned content manifests. Build reusable location modules for lighting, collision, navigation, interaction points, music and scene transitions. Keep handcrafted story moments authored and reviewed; use procedural variation only for supporting exploration, not to generate core narrative outcomes.

### 4. Expand the world

Develop the remaining regions one at a time with distinct environments, characters, discovery systems and narrative arcs. Each region should add new ways to investigate rather than simply increasing enemy or item numbers. Maintain progression through Explorer Rank, Knowledge, Reputation, Collection and Mastery without power creep.

### 5. Release readiness and operations

Profile representative low-, mid- and high-range phones; test keyboard, touch, browser resizing, orientation, save recovery and long sessions. Track asset loading, scene draw calls and memory usage. Establish backups, content compatibility checks, accessibility review and a realistic cadence only after the production pipeline is proven.

## Design guardrails

- Exploration and discovery should be meaningful without relying on repetitive grinding.
- Individual story arcs can resolve while the wider world's mystery remains open.
- Players can stop and return without losing important progress.
- Shared events should be asynchronous by design; live multiplayer is not a dependency.
- New regions should add depth, not inflate stats to make old content irrelevant.
- Clearly label unfinished regions and systems rather than presenting mock content as live gameplay.
