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
