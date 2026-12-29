# Burf Pani · Last Bell

A 3D browser freeze-tag match for 2–12 characters. Play solo against the CPU or invite friends over WebRTC. A WebGL 2 browser is required. The game runs locally in the browser after the files load. There are no runtime API keys, external assets or game servers.

![Last Bell courtyard and role picker](docs/last-bell.jpg)

## Play and develop

For offline play, open `dist/Burf-Pani.html` directly in a WebGL 2 browser. The single file contains the entire game, fonts and license notices.

Use Node 22.16 or later. Run `npm ci`, then `npm run dev` and follow the printed URL. Run `npm run build` for a static build in `dist/`. For hosting, serve the contents from the root of a site over HTTP or HTTPS. Each build also regenerates the offline HTML file.

For GitHub Pages, select **GitHub Actions** under **Settings → Pages → Source**. The [Pages workflow](.github/workflows/pages.yml) tests each push to `main` and publishes the standalone game as `index.html` so it works under the repository name. Pages only serves the game files. Multiplayer connections still go directly between browsers.

Select the team counts at the top of the lobby or open **Settings**. Use the minus and plus buttons to choose 1–4 chasers and 1–8 runners. Pick Denner (chaser) or Runner with the bottom-left button. The counts include your player, and CPU players fill the other seats. The game saves the split locally when browser storage is available. **Reset teams** restores one chaser and five runners.

Chasers need to freeze all runners simultaneously in 90 seconds. Runners win if any runner remains free at the buzzer. Tags happen on contact. Stand beside an ice crystal for about a second to rescue that teammate. Newly freed runners have a short immunity window.

| Action                           | Desktop                                        | Touch          |
| -------------------------------- | ---------------------------------------------- | -------------- |
| Move                             | WASD                                           | Left stick     |
| Look                             | Mouse, two-finger trackpad swipe or arrow keys | Swipe          |
| Jump or vault benches and crates | Space                                          | Up button      |
| Call for Pani when frozen        | Space                                          | Pani           |
| Switch runners when frozen       | E                                              | Swap           |
| Sprint (Denner only)             | Hold Shift                                     | Hold lightning |
| First/third person               | V                                              | Camera button  |
| Pause                            | Escape or P                                    | Pause button   |

Only chasers can sprint. Hold Shift while moving for up to six seconds, then release to recover. Runners use stamina only for vaults and see their meter during recovery. Jump toward the long side of a bench to hurdle it, or approach a stack of crates from any side to vault it. The bench costs 12% stamina, the low crate 14% and the full stack 20%.

Move the mouse or slide a finger on the trackpad to look around in either camera view. Two-finger swipes turn and tilt the camera with both axes inverted by default. Change **Invert touchpad camera** in Settings or the pause menu. The browser saves this preference locally when storage is available. The setting also affects mouse wheel scrolling. Click the courtyard to retry mouse capture if the browser releases the pointer.

When frozen, call for Pani to alert your teammates for four seconds. A pulsing ring on the minimap marks the caller. A CPU runner will try to help when safe. A human teammate can choose to respond. Every save takes 0.95 seconds beside the ice. In solo play you can switch to a free CPU runner and come back for the rescue yourself. The new runner retains their stamina. Your personal rescue count follows you across switches.

![Vaulting a fruit crate](docs/last-bell-crates.jpg)

The minimap rotates with the camera. Yellow is you, red marks other chasers, navy marks free runners, and blue marks frozen runners. A yellow arrow points toward an off-screen runner when you're chasing. As a runner, look for the blue rescue arrow and the red warning when the nearest chaser gets close.

![A third-person match as a runner in Last Bell](docs/last-bell-match.jpg)

## Multiplayer without a server

Each player opens their own copy of the same `dist/Burf-Pani.html` in a WebRTC-capable browser. No web host or internet connection is required when using the file. Use the same Wi-Fi or LAN with device-to-device traffic allowed. The ordinary **Play** button still starts solo play.

1. The host picks team counts and their own role in the lobby, then opens **Multiplayer → Host game**. Choose a character for a friend and select **Invite friend**.
2. Send the whole invite privately. The guest selects **Multiplayer → Join game**, pastes the invite and selects **Create reply**. Send the reply back to the host. Leave both windows open.
3. The host pastes the reply and selects **Connect**. Once the friend appears in the room, repeat with a fresh invite for each additional player. Invite and reply codes contain connection details and may include local addresses.
4. Select **Start match**. CPU players fill open spots. Each person controls their own camera and character. A star by a name and a ring on the minimap mark other human players. Click the court to capture the mouse. Calling for Pani works across devices. Swapping characters is solo-only.
5. Opening the menu releases your controls while the match continues. The host can start a rematch without new codes. A CPU replaces a guest who leaves mid-match. Closing the host ends the room for everyone.

If the connection fails, the host can open **Having trouble connecting?** and enter their own private IPv4 address from their device’s network settings before creating a fresh invite. This helps when the browser’s local names cannot be resolved. On the guest device, cancel the previous reply before pasting the new invite. Networks that isolate devices, block UDP or place players behind separate routers may prevent a direct connection. There is no external signaling, STUN or TURN service. Keep the host tab active to avoid browser suspension.

## Architecture

- `src/game.ts` is a pure TypeScript host. The local host advances at 60 ticks per second with a seeded generator. Movement, timers, rescue requests, shielding, pathfinding, collision and victory all run there. The roster takes an array of human IDs and fills every other slot with CPU logic.
- `Session` accepts world-space commands and exposes a serializable frame. Jump (Pani when frozen) and relay are one-shot inputs. A relay changes `localId` only in solo play. Read the current frame as a borrowed view, since the local host mutates its state in place. Serialize or clone at the point of transmission. A frame is suitable for display. Resuming the simulation on another host would also require internal AI and random state.
- `src/main.ts` translates keyboard, mouse and touch into commands, drives the session and displays its state. `src/kids.ts`, `src/world.ts` and `src/art.ts` generate the models, lighting, level and effects. `src/facades.ts` draws the plaster, windows, roof tiles and laundry. `src/foliage.ts` builds folded leaves and shades bark and veins. `src/illustration.ts` handles pencil strokes, character contours, rim lighting and ice highlights. `src/ui.ts` contains icons and sound effects.
- `src/peer.ts` exchanges one offer and answer per guest, including gathered ICE candidates. Each guest connects directly to the host on an ordered WebRTC data channel. `src/room.ts` handles private invites, seats and match lifecycle. There is no host migration or mid-round joining.
- `src/network.ts` runs the authoritative simulation on the host. The host binds incoming commands to the assigned seat, rejects stale rounds and expires idle inputs. Guests send input changes and heartbeats, then interpolate poses from snapshots sent at up to 30 Hz. The host sends results immediately.

## Verification

- `npm test` checks the game rules, all 32 team sizes, the camera, code validation, guest input and snapshot handling.
- After building, `npm run test:multiplayer` opens the standalone game in separate Chrome processes, pairs players through the UI, and checks a duel, rematch, CPU takeover, a three-player Pani rescue and room shutdown. It uses the host’s private IPv4 address when available. Set `AUTO_LAN=1` to test automatic discovery instead.
- With the dev server running, `node tests/teams-browser.mjs` checks the team controls, saved selections, the largest and smallest matches, and replay. Set `GAME_URL` to test the standalone file.
- With the dev server running, `node tests/camera-browser.mjs` checks third-person visibility in nine camera positions. Add `--tour` to capture six first-person views of the buildings, street props and trees in the OS temporary directory.
- `npm run balance` compares 40 seeded rounds each for CPU play and scripted chasing.
- With the dev server running, `node tests/gameplay-browser.mjs` checks vaults, sprint stamina, camera movement, a Pani call and a teammate switch using keyboard, mouse, wheel events and emulated touch.
- With the dev server running and Chrome installed, `node tests/preview.mjs` checks desktop and emulated touch controls, saving screenshots in the OS temporary directory. Set `GAME_URL` if the dev server uses a different URL. Add `--round` to wait for an end screen and check replay.

## Assets

The court, animated characters, folded leaves, gliders and pencil textures are generated from code. Curved clothing, articulated limbs and ink shading carry the illustrated style into both camera views. The title and controls use high-resolution paper scraps drawn by `src/stationery.ts`. The illustrated lobby uses a separate lineup. Playing a round restores the obstacles to their matching collision positions. Three.js is distributed under MIT. Kalam, Permanent Marker and Nunito are bundled locally under the SIL Open Font License. The full notices ship in `public/licenses/`.
