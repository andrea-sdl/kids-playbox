# iPhone Pro layout review

## Test sizes

| View | iPhone 15 Pro | iPhone 17 Pro |
| --- | ---: | ---: |
| Portrait | 393 × 852 | 402 × 874 |
| Landscape | 852 × 393 | 874 × 402 |
| Short landscape content | 852 × 295–300 | 874 × 300 |

These are CSS pixels at 3× device scale, based on the [iPhone 15 Pro display](https://support.apple.com/en-us/111829) and [iPhone 17 Pro display](https://support.apple.com/en-us/125090). The short height is a test case for browser chrome, not a claim about a fixed Safari height. The cloud touch-browser checks use simulated safe areas (59px at each short edge and 21px at the bottom in landscape; simulated portrait insets as well). They don't substitute for a physical iPhone or verify its motion sensor, Safari toolbar behavior, or frame rate.

## What changed

| Game | Layout decision |
| --- | --- |
| Blocks | Keep the build area and a working palette visible together. Four everyday shapes and five colors switch directly; More opens the full set, custom colors and finishes. Saved builds keep their original parts. |
| Dice Thrower | Put Roll, the count and latest result beside the tray in landscape. Buddy selection opens on demand, while past rolls remain available below. |
| Memory | Separate the controls from the board in landscape. Large boards pan inside the table instead of forcing the player to scroll the page; the fit control gives an overview. |
| Molecules | Put the formula and atom tray beside the bench on short wide screens so the puzzle and parts can be used together. |
| Dual N-Back | Keep the stimulus and answer controls side by side in landscape. The portrait layout keeps them stacked. |
| Turbo Drive | Fit driving to the short viewport rather than a fixed minimum height. Keep Drive pinned while garage choices scroll separately. |
| Skate Star | Do the same for Ride and the steering controls; the rider and course customization remain available. |
| Moth to the Moon | Keep the existing gameplay controls and compact the short-screen introduction. This branch is separate from the free-flight feature. |
| Moonboot Rescue | Keep Launch and Aim accessible and move the focus-mode readout clear of the utility buttons and notch. |
| Puddle Jump Band | Reserve the side touch zones in the camera framing and keep instructions out of the jump corridor. |
| The Lost Sock Bureau | Keep the shelf, resident and exit in the wide room view; move the interaction control off the clues. |
| The Forest Remembers | Keep walking controls above the home-indicator area, separate the location label from the walk strip, and retain a full-size Begin target. |

A large card grid, secondary settings, statistics and editing tools are intentionally allowed to scroll in their own areas or below the game. The target is to play without moving the whole page, not to cram every option into one view.
