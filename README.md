# Burf Pani · Last Bell

A 3D browser freeze-tag match for 2–12 characters. Play solo against the CPU, join an online room or invite friends over WebRTC. A WebGL 2 browser is required. Solo play and direct connections run entirely in the browser. Online rooms use Cloudflare Workers. The client needs no account or API keys.

[Play Burf Pani](https://burfpani.com/) · [How to play](https://burfpani.com/how-to-play/) · [Multiplayer rooms](https://burfpani.com/multiplayer/) · [Tips](https://burfpani.com/tips-and-tricks/) · [FAQ](https://burfpani.com/faq/)

![Last Bell courtyard and role picker](docs/last-bell.jpg)

## Play and develop

For offline play, open `dist/Burf-Pani.html` directly in a WebGL 2 browser. The single file contains the entire game, fonts and license notices.

Use Node 22.16 or later. Run `npm ci`, then `npm run dev` and follow the printed URL. Run `npm run build` for a static build in `dist/`. For hosting, serve the contents from the root of a site over HTTP or HTTPS. Each build also regenerates the offline HTML file.

Read about [the playground game](https://burfpani.com/baraf-pani/) and [the making of Last Bell](https://burfpani.com/about/). Vite builds the six guides from HTML fragments using `scripts/guides.mjs`. All guide content, navigation and structured data are available without JavaScript.

Cloudflare redirects the old workers.dev page and www to the main site. The [Pages workflow](.github/workflows/pages.yml) tests each push to `main` and publishes a redirect for the old GitHub Pages URL, preserving room and direct invite fragments. Deploy the live game separately with `npm run room:deploy`.

Select the team counts at the top of the lobby or open **Settings**. Use the minus and plus buttons to choose 1–4 chasers and 1–8 runners. Pick Denner (chaser) or Runner with the bottom-left button. The counts include your player, and CPU players fill the other seats. The game saves the split locally when browser storage is available. **Reset teams** restores one chaser and five runners.

The 52 × 50 courtyard has a clear outside lane. Cut back through the benches and crates to break a chase.

Chasers need to freeze all runners simultaneously in three minutes. Runners win if any runner remains free at the buzzer. Tags happen on contact. Stand beside an ice crystal for about a second to rescue that teammate. Newly freed runners have a short immunity window.

| Action                           | Desktop                                        | Touch          |
| -------------------------------- | ---------------------------------------------- | -------------- |
| Move                             | WASD                                           | Left stick     |
| Look                             | Mouse, two-finger trackpad swipe or arrow keys | Swipe          |
| Jump or vault benches and crates | Space                                          | Up button      |
| Call for Pani when frozen        | Space                                          | Pani           |
| Switch runners when frozen       | E                                              | Swap           |
| Sprint                           | Hold Shift                                     | Hold lightning |
| First/third person               | V                                              | Camera button  |
| Pause                            | Escape or P                                    | Pause button   |

Hold Shift or the lightning button while moving. A full meter gives runners three seconds of sprint and chasers six seconds. Release to recover. Vaults draw from the same meter. Jump toward the long side of a bench to hurdle it, or approach a stack of crates from any side to vault it. The bench costs 12% stamina, the low crate 14% and the full stack 20%.

Move the mouse or slide a finger on the trackpad to look around in either camera view. Two-finger swipes turn and tilt the camera with both axes inverted by default. Change **Invert touchpad camera** in Settings or the pause menu. The browser saves this preference locally when storage is available. The setting also affects mouse wheel scrolling. Click the courtyard to retry mouse capture if the browser releases the pointer.

Open **Graphics** in Settings or the pause menu to see frame rate. **Auto** updates shadows at about 30 Hz and switches to **Performance** after two consecutive slow samples below 45 FPS during play. Performance limits drawing resolution and caches courtyard shadows while keeping soft shadows under players. **Full detail** draws moving shadows every frame and uses the original resolution cap.

When frozen, call for Pani to alert your teammates for four seconds. A pulsing ring on the minimap marks the caller. A CPU runner will try to help when safe. A human teammate can choose to respond. Every save takes 0.95 seconds beside the ice. In solo play you can switch to a free CPU runner and come back for the rescue yourself. The new runner retains their stamina. Your personal rescue count follows you across switches.

![Vaulting a fruit crate](docs/last-bell-crates.jpg)

The minimap rotates with the camera. Yellow is you, red marks other chasers, navy marks free runners, and blue marks frozen runners. A yellow arrow points toward an off-screen runner when you're chasing. As a runner, look for the blue rescue arrow and the red warning when the nearest chaser gets close.

![A third-person match as a runner in Last Bell](docs/last-bell-match.jpg)

## Multiplayer

[Open the game](https://burfpani.com/). The ordinary **Play** button starts solo play.

### Online rooms

Choose team sizes, then select **Multiplayer → Create online room**. Share the six-character room code or use **Copy link**. Friends open the link or type the code in Multiplayer and select **Join room**. Everyone picks a role and selects **Ready up**. The creator starts the match. The game fills empty seats with CPUs.

The server runs gameplay even when the creator is in a menu or leaves. Keep your tab open. If the network drops, the tab automatically tries to reclaim its seat for up to 20 seconds. After that, a CPU takes over. Exiting deliberately gives up the seat immediately. When the creator leaves, another player takes over lobby controls. Room codes are shared invitations, so only send them to friends. A code cannot reclaim an occupied seat. Restarting the Worker ends active rooms.

### Direct play

Select **Multiplayer → Direct play · P2P**. Opening the standalone HTML file offline takes you directly to this option. Everyone needs a WebRTC-capable browser.

1. The host chooses team sizes in Settings, then opens **Create room → Invite friend**. Leave **Internet play** on to try connecting across networks. Turn it off on both devices for LAN-only connections.
2. Keep the host tab open. Select **Copy link** or **Share** and send the invitation privately. Nearby players can scan **Show QR** with a phone camera. The guest opens the link, selects **Join**, sends their reply link back and keeps their game open.
3. The host opens the reply link in the same browser and profile on the original device, then returns to the host tab and selects **Accept**. If the browser cannot pass the reply between tabs, paste the reply link directly into the host tab. Create a fresh invite for each friend.
4. In the **Team lobby**, everyone chooses **Chaser** or **Runner**. The host starts with their previous selection. Tap a selected role to free it for a teammate. Each person selects **Ready up** or **Unready** to change their choice. The host can start when everyone is ready. The CPU fills all remaining places.
5. Each person controls their own camera and character. A star by a name and a ring on the minimap mark other human players. Click the court to capture the mouse. Calling for Pani works across devices. Swapping characters is solo-only.
6. Opening the menu releases your controls while the match continues. The host can reopen the team lobby after a round, change roles and invite more people without exchanging codes again with connected friends. A CPU replaces a guest who leaves mid-match. Closing the host ends the room for everyone.

![Burf Pani team lobby with player portraits and roles](docs/team-lobby.jpg)

**Private invitations**

Share links and QR codes only with trusted friends. They contain WebRTC connection details, including potential IP addresses. The game generates QR codes locally. The link data follows the `#` in the URL, so the hosting service does not receive it in the HTTP request. Keep the two original tabs open until you finish playing. If either side closes or refreshes their game, generate a new invite.

For offline play, use **Show link or manual code → Copy code**. Guests paste the BP2 invite in **Multiplayer → Join game** and the host pastes the BP2 reply in the original tab. This also works with full links. The standalone file and localhost builds generate links to the public game, so opening those links needs internet access. Manual codes work without accessing the hosted game.

**Connection tips**

Internet play uses public STUN services from Cloudflare and Google to discover network addresses when creating an invite or reply. Game data flows directly between players. Some router configurations, carrier networks and firewalls prevent direct connections even if STUN succeeds. The game has no TURN relay or matchmaking service. Try another network or use the same Wi-Fi. Keep the host tab active to avoid browser suspension.

For the smoothest play, refresh the game on both devices before creating the room. Guests can open the in-game menu to see the estimated time between input and host acknowledgement, including game processing, and how many fresh position updates arrived per second. A low FPS reading suggests switching Graphics to Performance. A low update rate with high FPS suggests checking the connection and host device. **Waiting for host…** appears when no fresh match update has arrived for 600 ms. Movement prediction pauses during longer interruptions and resumes when updates return. Older cached versions can still play using the original connection mode.

On a shared LAN, the host can open **Having trouble connecting?** and enter their own private IPv4 address before creating a fresh invite. This can help when the browser’s local device names cannot be resolved. On the guest device, cancel the previous reply before pasting the new invite.

## Cloudflare setup

Use `npm run build` followed by `npm run room:dev` to run the Worker and matching game locally at http://localhost:8787. Run `npm run test:rooms` in another terminal. Set `GAME_URL` to test a deployed build. The Vite dev client connects to the published backend by default.

For deployment, sign in with `npx wrangler login`, check the account in `npx wrangler whoami`, then run `npm run room:deploy`. This builds the game, deploys the Worker and publishes a copy of the game using Workers Static Assets. The first deployment creates a SQLite-backed Durable Object class. For a fork, update the domain routes in `wrangler.jsonc`, the addresses in `src/site.ts`, the allowed origins in `worker/index.ts`, and the links and search metadata in the HTML, guide template, sitemap, robots.txt, llms.txt and Pages redirect. The hexadecimal text file at the public root is the public IndexNow ownership file for burfpani.com. Replace it with your own file for a different domain. No credentials belong in the repository.

The [Workers Free limits](https://developers.cloudflare.com/durable-objects/platform/pricing/) are shared across the account. Active rooms consume request and duration quotas. Rooms close when empty and inactive lobbies close after five minutes. No scores, credentials or tick snapshots are written to SQLite. Direct play and solo play still work when the online quota runs out.

## Architecture

- `worker/index.ts` routes each code to a single Durable Object. It owns seats, starts the simulation on a timer and validates input and lobby commands. Both the creator and other players use the same predicted guest client through `src/online.ts`. Reconnection uses an in-memory private token sent over the socket.

- `src/game.ts` is a pure TypeScript host. The local host advances at 60 ticks per second with a seeded generator. Movement, timers, rescue requests, shielding, pathfinding, collision and victory all run there. The roster takes human IDs and fills every other slot with CPU logic. Multiplayer passes the exact list of chasers to keep character IDs stable across role changes.
- `Session` accepts world-space commands and exposes a serializable frame. Jump (Pani when frozen) and relay are one-shot inputs. A relay changes `localId` only in solo play. Read the current frame as a borrowed view, since the local host mutates its state in place. Serialize or clone at the point of transmission. A frame is suitable for display. Resuming the simulation on another host would also require internal AI and random state.
- `src/main.ts` translates keyboard, mouse and touch into commands, drives the session and displays its state. `src/kids.ts`, `src/world.ts` and `src/art.ts` generate the models, lighting, level and effects. `src/facades.ts` draws the plaster, windows, roof tiles and laundry. `src/foliage.ts` builds folded leaves and shades bark and veins. `src/illustration.ts` handles pencil strokes, character contours, rim lighting and ice highlights. `src/ui.ts` contains icons and sound effects.
- `src/links.ts` packs WebRTC descriptions into compressed URL fragments. `src/share.ts` handles local QR generation, native sharing and clipboard fallback. Reply links use a temporary BroadcastChannel scoped to the invite key.
- `src/peer.ts` exchanges one offer and answer per guest, including gathered ICE candidates. Each guest connects directly to the host over WebRTC. Lobby changes, a backup copy of each jump or Pani call and the final result use reliable, ordered delivery. Frequent commands and compact position updates use a second unordered channel with no retransmissions. Both peers must support this mode, otherwise they use the original ordered channel. `src/room.ts` handles private invites, seats and match lifecycle. `src/lobby.ts` checks team capacities and readiness. The host reconciles simultaneous role requests in arrival order. There is no host migration or mid-round joining.
- `src/network.ts` runs the authoritative simulation on the host. The host binds incoming commands to the assigned seat, rejects stale rounds and expires idle inputs. Guests predict their own movement, jumps and vaults using the same 60 Hz movement code as the host. Each snapshot includes the last applied input sequence and how many extra ticks it was held. The guest replays recent unconfirmed inputs, smooths small corrections and interpolates other players at render time. Guests buffer recent poses and continue known movement through short gaps for up to ten simulation ticks with obstacle collisions. Tags, rescues and scores always come from the host. Each snapshot is independent and sent at up to 30 Hz.

## Verification

- `npm test` checks the game rules, all 32 team sizes, the camera, code validation, guest input and snapshot handling.
- After building, run `node tests/performance.mjs` for a rotating-camera benchmark in Chrome. Set `GRAPHICS=light` or `GRAPHICS=full` to compare against Auto.
- After building, `npm run test:multiplayer` opens the standalone game in separate Chrome processes, pairs players through the UI, and checks a duel, rematch, CPU takeover, a three-player Pani rescue and room shutdown. Set `MOTION_DELAY_MS=100` to add 100 ms each way, drop every tenth motion packet and delay every fourth by an extra 65 ms. Set `LAN_ONLY=1` for a local test with the private IPv4 fallback, or `REQUIRE_STUN=1` to require a selected server-reflexive route. Set `GAME_URL` to test a live deployment. Set `GAME_URL=https://game.test/burf-pani/` to test the local build with simulated HTTPS hosting, including QR decoding and cross-tab reply delivery.
- With the dev server running, `node tests/teams-browser.mjs` checks the team controls, saved selections, the largest and smallest matches, and replay. Set `GAME_URL` to test the standalone file.
- With the dev server running, `node --experimental-strip-types tests/camera-browser.mjs` checks the full orbit clearance against the actual street geometry, visibility at all four corners and along the sidelines, and switching between camera views. Add `--tour` to capture six first-person views of the buildings, street props and trees in the OS temporary directory.
- `npm run balance` compares 40 seeded rounds each for CPU play, scripted chasing, a scripted runner against the CPU in a team and a duel, and two scripts playing against each other. The scripts use player controls and know all positions. They are repeatable comparisons, not human win rates.
- With the dev server running, `node tests/gameplay-browser.mjs` checks vaults, sprint stamina, camera movement, a Pani call and a teammate switch using keyboard, mouse, wheel events and emulated touch.
- With the dev server running and Chrome installed, `node tests/preview.mjs` checks desktop and emulated touch controls, saving screenshots in the OS temporary directory. Set `GAME_URL` if the dev server uses a different URL. Add `--round` to wait for an end screen and check replay.

## Assets

The court, animated characters, folded leaves, gliders and pencil textures are generated from code. Curved clothing, articulated limbs and ink shading carry the illustrated style into both camera views. The title and controls use high-resolution paper scraps drawn by `src/stationery.ts`. The illustrated lobby uses a separate lineup. Playing a round restores the obstacles to their matching collision positions. Three.js, fflate and uqr are distributed under MIT. Kalam, Permanent Marker and Nunito are bundled locally under the SIL Open Font License. The full notices ship in `public/licenses/`.
