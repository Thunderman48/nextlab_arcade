# Credits

Every outside asset and library used in nextlab_arcade, with its creator and license.

## Code libraries
| What | Creator | License | Used in |
| --- | --- | --- | --- |
| [Trystero](https://github.com/dmotz/trystero) 0.27.0 (`@trystero-p2p/core`, `nostr`) | Dan Motzenbecker | MIT | `vendor/trystero/` (multiplayer) |
| [Phaser](https://phaser.io) 3.90.0 | Richard Davey, Phaser Studio | MIT | `vendor/phaser.min.js` (every game) |
| [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1) 3.2.0 | Paul Miller | MIT | bundled in `vendor/trystero/trystero-nostr.min.js` |

Full license texts: `vendor/trystero/LICENSES.txt`, `vendor/phaser-LICENSE.md`.

## Fonts
From [Google Fonts](https://github.com/google/fonts), cut down to the Korean syllables and symbols we use (allowed: no Reserved Font Names). License texts are in `vendor/fonts/`.

| Font | Creator | License | File |
| --- | --- | --- | --- |
| Black Han Sans | Zess Type | SIL OFL 1.1 | `vendor/fonts/BlackHanSans-Regular.woff2` |
| Barlow Condensed (SemiBold Italic, ExtraBold Italic) | Jeremy Tribby | SIL OFL 1.1 | `vendor/fonts/BarlowCondensed-*.woff2` |
| Gothic A1 (Medium, Bold) | HanYang I&C | SIL OFL 1.1 | `vendor/fonts/GothicA1-*.woff2` |

## Art and sound
None from outside. Game art is drawn in code (`shared/skins.js` and each game's `main.js`); gallery pictures are screenshots of the games; sound effects and music are synthesized in `shared/sfx.js`.
