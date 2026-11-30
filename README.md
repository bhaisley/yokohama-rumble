# Yokohama Rumble

**[Play in your browser](https://bhaisley.github.io/yokohama-rumble/)** · [Download for offline play](https://github.com/bhaisley/yokohama-rumble/archive/refs/heads/main.zip)

Created by **Preston (age 8)** and **Yuki (age 4)**, with help from Dad. Preston wrote the prompts, Yuki was the creative consultant, and both kids playtested the game. Dad supervised.

Preston and Yuki are headed to a karate tournament in Yokohama. Help them fight their way from Monroe to SeaTac, across the Pacific and through Narita with their corgis, Shuki and Taco. Pick a sibling for solo play, or play together on one screen.

![Preston, Yuki, Shuki and Taco at Yokohama harbor](dist/art/key-art.webp)

## The black belt run

Choose Easy, Normal or Hard. Each of the five stages has nine encounters and its own boss. Land hits to build power for Preston’s **Thunder Dash** or Yuki’s **Cherry Blossom Spin**. With both meters full, combine them for **Sakura Thunderstorm**.

Dropped fruit restores health. Stand beside a fallen sibling for one second to revive them. Each sibling earns a promotion for finishing a stage without a knockout. Five clean stages earn a black belt. If both siblings go down together, the run ends.

## Arcade moves

- **Directional throw.** Get close to a light enemy, hold left or right, and tap Throw. A tossed enemy can knock into another one in the same lane.
- **Launcher.** Tap Punch, Punch, Kick in rhythm. Either sibling can catch the airborne enemy with a punch or kick, for up to two follow-up hits. Catch your sibling’s launch or toss to earn a **Team Juggle** callout. Bosses and Stone Ogres stay grounded.
- **Practice dojo.** Choose **Practice dojo** on the title screen to try all three drills on two training partners. Swap siblings or bring in player two. Practice keeps your campaign checkpoint, belt progress, and high scores separate.

## High scores

The leaderboard keeps ten team scores for each combination of play mode and difficulty. A game over or a campaign victory saves the team’s score. Pick **Edit initials** on the results screen to sign a qualifying score. Open **Leaderboard** from the title screen or pause menu to see the rankings. Each browser keeps its own scores on that device.

## Controls

| Action | Xbox | PlayStation | Keyboard P1 | Keyboard P2 |
| --- | --- | --- | --- | --- |
| Move | Left stick or D-pad | Left stick or D-pad | W A S D | Arrow keys |
| Punch | X | □ Square | F | J |
| Kick | Y | △ Triangle | G | K |
| Jump | A | × Cross | Space | L |
| Throw | B | ○ Circle | T | O |
| Guard | LB | L1 | R | U |
| Special | RB | R1 | H | I |
| Team super in solo | RT | R2 | Shift + H | — |
| Swap siblings in solo | View or left stick click | Create/Share or L3 | Q | — |
| Pause or resume | Menu | Options | P / Esc to pause | P / Esc to pause |

The D-pad and left stick navigate menus. **A / Cross** selects and **B / Circle** goes back. With one controller and a keyboard, start co-op using the controller to play Preston, or use the keyboard to start and give the controller to Yuki. A second controller can join a solo run with **Menu / Options**. With two full power meters in co-op, both players press **Special** within a beat. Touch controls include Throw and Team super.

## Offline play and source

Extract the downloaded ZIP, then open `index.html` in a modern browser with WebGL enabled. The game, art, music and sound effects are included. The editable game source lives in `dist/`. Run `node --test` from the project folder to check combat, controllers, and high scores.
