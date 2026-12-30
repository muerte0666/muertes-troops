# Muerte's Troops

**Current release 14.0.4** · [Module profile](https://www.muertesrpg.com/foundry/modules/muertes-troops)

Manage PF2e troop figures, formations, shared HP and troop thresholds. Requires Foundry VTT v14. Uses the Pathfinder 2e system's native troop implementation.

## Install and update

In Foundry Setup, open **Add-on Modules → Install Module** and paste this public manifest URL.

```text
https://raw.githubusercontent.com/muerte0666/muertes-troops/main/manifest.json
```

Enable the module under **Manage Modules**. Use Foundry's package update control for manifest installs. For a manual install, get the [release ZIP](https://github.com/muerte0666/muertes-troops/releases/download/v14.0.4/muertes-troops-14.0.4.zip).

## At the table

- Drag a PF2e NPC with the `troop` trait onto a square-grid scene.
- PF2e creates its native synchronized troop segments.
- Muerte's Troops expands each native Large segment into four Medium figure tokens, producing a 4×4 formation at full HP.
- Crossing a PF2e troop threshold removes one complete four-figure segment.
- At 0 HP, the primary figure remains in the encounter and follows PF2e's normal defeated-token rules.
- PF2e Effects added to the primary figure are synchronized to every other surviving figure. Effects of auras are not: PF2e applies them to each figure inside the aura.
- The selected troop can be packed back into formation with **Form Up Selected Troop** in the token controls.

The module preserves PF2e's native troop ID, synthetic actors, shared HP, combatant, initiative, and turn-marker behavior. It does not convert ordinary NPCs into troops; the actor must use PF2e's native `troop` trait and HP thresholds.

## Console API

```js
game.muertesTroops.expand()
game.muertesTroops.formUp()
game.muertesTroops.sync()
```

Each function defaults to the first selected troop token.

Automatic expansion, threshold removal, and effect mirroring run on the active GM with the lowest user ID. Native troop expansion through the console or Form Up also requires that GM; other GMs can form up already expanded troops. The coordinating role is recalculated for each operation as GMs connect or disconnect.

## Home / Splash

The Home/Splash window appears for GMs once per module version. It can be reopened from:

- **Configure Settings -> Muerte's Troops: Home / Splash**
- `game.muertesTroops.openHome()` in the console

An optional client setting shows it on every startup.

[Changelog](../CHANGELOG.md)
