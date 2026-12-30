## 14.1.1

Thanks to Umek for contributing this change.

- Leave the effects of auras to PF2e, so they apply only to the figures inside the aura instead of the whole troop.

## 14.1.0

Thanks to Umek for reviewing Troops and contributing fixes and test coverage.

- Keep the figure that PF2e uses in the combat tracker when a troop shrinks, so the troop stays in the encounter.
- Continue the segment numbers when some segments arrive late, instead of placing them on top of the first ones.
- Expand a troop in one write, so a failure no longer leaves it incomplete.
- Remove the troop figure data from the prototype token after **Assign Token**, so new troops expand again.
- Let the next figure take over when the primary figure is deleted by hand.
- Copy an effect that grants another effect once per figure, and remove both together.
- Change and remove effects that a troop had before it was expanded.
- Avoid an error when an effect on a troop runs out.
- Do not trigger movement prompts in Muerte's Reactions when figures are expanded or close ranks after a threshold.
- Form up on the grid while figures are still moving, and only once per click.
- Show the installed version in the Home window title, and make the settings buttons readable with the light theme.

## 14.0.4

- Distribution packaging: Foundry v14 only; public GitHub release delivery.
- Runtime files unchanged from 14.0.3.

# Changelog

All notable changes to Muerte's Troops are collected here.

## 14.0.3

- Removed the Home/Splash discount pill and referral link.
- Corrected the Home/Splash zero-HP description to explain primary-figure preservation.
- Assigned automatic expansion, threshold synchronization, and effect mirroring to one connected GM, elected by user ID, to avoid duplicate writes across GM clients.
- Rescheduled expansion and threshold synchronization when a troop operation is busy.
- Added console and notification reporting for scheduled operation and effect synchronization failures.

## 14.0.2

- Preserved the primary troop token when the troop reaches 0 HP so PF2e can retain its encounter combatant and apply the normal defeated state.
- Marked the primary figure explicitly and excluded it from every automatic threshold deletion.
- Synchronized PF2e Effect item creation, updates, and removal from the primary figure to every surviving troop figure.

## 14.0.1

- Recreated PF2e Troops Helper as Muerte's Troops for Foundry VTT 14 and PF2e 8.
- Integrated with PF2e's native troop token IDs, synthetic actors, combatants, shared HP, and threshold data.
- Expanded each native Large troop segment into four Medium figure tokens.
- Added automatic four-figure removal at each native troop threshold.
- Added a V14 token-control action to pack the selected troop into formation.
- Added automatic conversion of existing native troop tokens when their scene is viewed.
- Added the Muerte module-family Home/Splash window with framed orange-and-blue styling, usage guidance, settings access, author links, and release metadata.
- Added per-version splash display and an optional show-every-startup client setting.
- Added Home/Splash and Form Up access through Configure Settings.
- Established the standard `current`, `dist`, `archive`, `notes`, and `tools` release workflow.
- Added version-validated packaging that retains the newest two builds in `dist` and moves older builds to `archive`.
