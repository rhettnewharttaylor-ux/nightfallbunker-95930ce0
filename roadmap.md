# Nightfall Bunker copy

- [x] Copy the complete game, account screens, and interface from the GitHub source.
- [x] Recreate saved worlds, profiles, memberships, chat, and realtime access in Lovable Cloud.
- [x] Run the source tests and verify the game and account flows in the browser.
- [ ] Import existing player and world records when CSV or JSON exports are supplied.
- [x] Review the pasted world-save/account data and confirm its missing fields and format before importing it.
- [x] Walk the user through exporting profiles and worlds from the original project.
- [x] Resolve the independent review findings for large-world saves, shared keypad unlocks, and active-world deletion.

## Uploaded follow-up list

- [x] Fix save failures with automatic recovery and add one-click JSON world export/restore.
- [x] Add stealth code entry and confetti for the `nightfall` code.
- [x] Add Haunted Mode. Settings, saved mode state, cosmetic ruins, harmless apparitions, light dips and ghost whispers added; rules and browser controls verified. Sound quality still needs a real-device check.
- [ ] Add remote player controls.
- [ ] Add Ghost / Appear Offline.
- [ ] Add customizable animal bomb sizes.
- [ ] Make multiplayer code actions instant without the share-tools gate.
- [ ] Add an external remote admin dashboard.
- [x] Add flight descend controls.
- [x] Make barriers removable.
- [x] Add instant flood draining and the 3141 Drain Flood button.
- [x] Polish and verify coded keypad doors.
- [ ] Add water receding physics, sponge blocks, and evaporation.
- [ ] Fix duplicate saves and shared-world syncing, with host/shared badges.
- [ ] Complete host-authoritative multiplayer synchronization.
- [ ] Add fluid buckets and Minecraft-style fluid flow.
- [ ] Add wall-mounted ladder visuals.
- [ ] Add zombie drowning and roof-aware sunlight.
- [ ] Add sneak/crouch, edge-snapping, and mobile sprint.
- [ ] Add craftable river rafts.
- [ ] Add weapons, combat, and hunting.
- [ ] Add player armor and equipment.
- [ ] Add waypoints, signs, and world export/import. Local pin/sign controls and save round-trip are added and unit-tested; map markers, readable in-world signs, multiplayer sync, and browser verification remain.
- [ ] Add dynamic audio and footsteps.
- [x] Polish multiplayer chat with incoming chimes, typing indicators, unread counts and shared read receipts.

## Furniture and flowers
- [x] Add shaped tables, end tables, chairs, sofas, TVs, nightstands and pool chairs.
- [x] Add flowers, flowerpots and planting flowers inside pots, with save/restore support.
- [x] Test placement, planting, persistence and visible furniture in the game.

## Shared progress request
- [ ] Let every world member save the same shared world, preserving ownership and each player’s progress.
- [ ] Synchronize terrain, water, furniture, signs, waypoints, doors, creatures and Haunted Mode; recover live state after joining or reconnecting.
- [ ] Test shared-save permissions and multiplayer synchronization, and verify available browser flows.

## Game smoothness
- [ ] Reduce repeated decoration rendering and multiplayer world scans without removing world content.
- [ ] Spread terrain rebuilds across frames and adapt resolution for slower devices.
- [ ] Add a performance readout and verify gameplay, rendering, and regression tests.

## Chat improvements
- [x] Keep chat listening while closed and show new-message chimes and unread badges.
- [x] Show live typing indicators and persist read/unread progress per world member.
- [x] Test message notifications and reading behavior. Live two-player typing, delivery, unread counts and read receipts passed; chime dispatch and muting passed automated tests. Audible quality needs a real-device check.

## Nether dimension
- [ ] Add Nether caverns, lava seas, portal travel and safe return without losing the main world.
- [ ] Add netherite, netherrack, diamonds and obsidian to generation, mining and Inventory.
- [ ] Preserve both dimensions in saves/backups and synchronize whole-group travel.
- [ ] Test dimension persistence, portal rules and visible travel.
- [ ] Make lava reddish, luminous and gently animated.
- [ ] Give lava gravity, slower bounded spreading and fluid surfaces like water.
