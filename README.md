# Vanguard Zero · Operation Wildfront

## Play on desktop

Extract the whole Wildfront-Play.zip archive. Open Wildfront/Play.html in Chrome or Edge with hardware acceleration enabled. Keep the assets and data folders beside Play.html. You can play Quick Play and Campaign offline. No installer or server is required.

Choose a map on the right, choose a mode on the left and press Enter for a bot match. Click inside the arena to capture the mouse. Press Escape to release it or pause. Save data stays in your browser. Progress can be separate for a hosted copy and a local file.

## First deployment

- **Pinefall** is a 64 × 74 m logging camp on a Canadian mountain lake. Try Domination. Take the winding trail past the timber stacks and cover the clearing with the Summit M8.
- **Ember Shrine** is a 72 × 60 m autumn garden in Japan. Try Hardpoint. Follow the lanterns around the plaster walls and switch to the Briar 12 for the courtyard.
- **Iron Veil** now has 12 missions. Survive three waves in Last Signal and hunt the courier in Red Leaves. Finish the previous missions to unlock them or choose Unlock All Missions on the campaign screen.

Four supply cases on each new map are marked with crosses on the radar. Hold F beside one for three quarters of a second to equip its weapons and equipment for the match. A case refills after 32 seconds. Your saved Armory class stays intact.

| Case | Weapons | Equipment |
| --- | --- | --- |
| Lookout | Summit M8 and Kestrel .50 | Semtex and smoke |
| Vanguard | Hailstorm and Comet HE | Remote C4 and stim |
| Pathfinder | Rook 14 and FN 502 | Thermite and stun |
| Warden | Briar 12 and plasma rifle | Frag and flashbang |

Earn up to 700 bonus XP in a match by using two different cases, getting kills with three different weapons and scoring five headshot kills. Smoke obscures bot sightlines. Thermite continues burning after impact. Press G again after throwing C4 to detonate it.

## Default controls

| Input | Action |
| --- | --- |
| W A S D and mouse | Move and look |
| Left and right mouse buttons | Fire and aim |
| Shift, Space, C | Sprint, jump, crouch or slide |
| R, Q, I, V | Reload, swap weapons, inspect, melee |
| G, E, F | Lethal, tactical, interact |
| 4, Tab, Esc | Call streak, scoreboard, pause |

Open Settings to adjust bindings, sensitivity, audio and graphics.

## Build from source

Use Node.js 22.12 or later. From the FPS-Project folder run the following commands.

```sh
npm install
npm run dev
```

The development server uses port 3000. Run `npm run lint` for type checks and `npm test` for game tests. Run `npm run build` for the hosted site in dist or `npm run portable` to also produce build/Wildfront. The portable packer embeds assets in local scripts so the browser can open the game directly. Models and HDR environments load on demand.

Online rooms use the project's existing WebSocket relay and require connectivity. Use the same game build for all players. Live multiplayer and performance on a range of physical GPUs still need testing. Local smoke and tactical effects are designed for the bot game.

The source ZIP includes a complete project. To bring only the changes into an existing checkout, use the included Wildfront.patch with `git am` on a clean branch based on commit 33650f6e2f09cfbc1b8d15ff6ec4cfcd32eb9419. Skip the patch when using the complete source folder.

## Art and sound

This edition retains the project's weapon models and sound assets, adds six procedural weapon variants, and uses Web Audio for environmental and combat effects. The new menu, map previews and landscape imagery use generated artwork. Font licenses for Barlow Condensed, JetBrains Mono and Plus Jakarta Sans are included with the fonts.
