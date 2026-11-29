# Yokohama Rumble

**[Play in your browser](https://bhaisley.github.io/yokohama-rumble/)** · [Download for offline play](https://github.com/bhaisley/yokohama-rumble/archive/refs/heads/main.zip)

Created by **Preston (age 8)** and **Yuki (age 4)**, with help from Dad. Preston wrote the prompts, Yuki was the creative consultant, and both kids playtested the game. Dad supervised.

Preston and Yuki are headed to a karate tournament in Yokohama. Help them fight their way from Monroe to SeaTac, across the Pacific and through Narita with their corgis, Shuki and Taco. Pick a sibling for solo play, or play together on one screen.

![Preston, Yuki, Shuki and Taco at Yokohama harbor](dist/art/key-art.webp)

## The black belt run

Choose Easy, Normal or Hard. Each of the five stages has nine encounters and its own boss. Land hits to build power for Preston’s **Thunder Dash** or Yuki’s **Cherry Blossom Spin**. With both meters full, combine them for **Sakura Thunderstorm**.

Dropped fruit restores health. Stand beside a fallen sibling for one second to revive them. Each sibling earns a promotion for finishing a stage without a knockout. Five clean stages earn a black belt. If both siblings go down together, the run ends.

## High scores

The leaderboard keeps ten team scores for each combination of play mode and difficulty. A game over or a campaign victory saves the team’s score. Pick **Edit initials** on the results screen to sign a qualifying score. Open **Leaderboard** from the title screen or pause menu to see the rankings. Each browser keeps its own scores on that device.

## Controls

| Action | Player one | Player two | Gamepad |
| --- | --- | --- | --- |
| Move | W A S D | Arrow keys | Left stick or D-pad |
| Punch / kick | F / G | J / K | A / X |
| Jump / guard | Space / R | L / U | B / LB |
| Special | H | I | Y |

In solo, press **Q** or **View** to swap siblings. Trigger the team super with **Shift + H** or **RB + Y**. In co-op, both players press their own special within a beat. Press **P**, **Escape** or **Start** to pause. The D-pad moves through menus, **A** selects and **B** goes back. Touch controls appear on supported devices.

## Offline play and source

Extract the downloaded ZIP, then open `index.html` in a modern browser with WebGL enabled. The game, art, music and sound effects are included. The editable game source lives in `dist/`. Run `node --test tests/campaign.test.cjs tests/leaderboard.test.cjs` from the project folder to check campaign and leaderboard behavior.
