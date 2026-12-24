# Gridlock theory (6×6, two players)

Player 1 starts bottom right and moves first (one edge). Player 2 starts top left.

## Where this comes from

- **Engine games:** 20,000 self-play games at 50,000 positions a move, then 2,515 stronger ones at 150,000 to 300,000. Openings were varied at random, the rest was played to win. Percentages are the stronger games unless marked, counting a draw as half.
- **Opening explorer:** all 5,551 positions after 11 moves, searched 22 moves deeper and worked back to the best replies. "Cells lost" comes from here. It agrees with the games: positions it rates 3 cells down won 1%, 3 cells up won 91%.
- **Rules:** the fast engine matched `sim.ts` on every move of 20,000 random games.

It is strong evidence, not proof: the game isn't solved. Engine games from the same opening often repeat, so treat any one matchup as a guide.

## The big picture

- Player 2 has a small edge: 44% wins, 36% losses, 20% draws. The deep search from the start hovers between level and one cell down for player 1.
- Games last about 68 edges and usually end when a lead can't be caught.

## Openings

Write a line as seen from its own corner: **F** along the first wall, **U** away from it, **B** and **D** back again. Which wall you pick doesn't change the name.

The first three edges set the family but predict almost nothing (1 to 3% of results). **The fourth edge is the real choice**, and each family has one main line. Those get the plain names.

| Family | Main line | Sidelines (cells lost, as player 1 / player 2) |
| --- | --- | --- |
| Slough (FFF) | **Slough** FFFU | Full Slough FFFF (1.2 / 0.7) |
| Wing (FFU) | **Wing** FFUU | Stepped Wing FFUF (0.8 / 0.8), Gallery FFUB (0.9 / 1.1) |
| Staircase (FUF) | **Staircase** FUFU | Flat Stair FUFF (0.4 / 0.9), Broken Stair FUFD (1.1 / 1.2) |
| Pincer (FUU) | **Pincer** FUUF | Long Pincer FUUU (0.6 / 1.0), Tall Gallery FUUB (1.7 / 2.0) |
| The Cell (FUB) | **The Cell** FUBD | Open Cell FUBU (0.3 / 0.8) |

How player 1 scores:

| | Player 2 on a main line | Player 2 on a sideline |
| --- | --- | --- |
| **Player 1 on a main line** | 42% | 71% |
| **Player 1 on a sideline** | 34% | 57% |

The one exception is the Flat Stair, which did no worse than the main Staircase for player 1.

The fifth edge matters when it turns for home and starts a shape: the Bastion (FFUUB), Ell (FFUBU), Side Cell (FFUBD or FUFDB) and Long Gallery (FFFUB).

### Results by line

| Line | Player 1 | Player 2 |
| --- | --- | --- |
| Slough | 69% | 45% |
| Wing | 60% | 71% |
| Staircase | 42% | 57% |
| Pincer | 44% | 80% |
| The Cell | 35% | 43% |
| The Ell | 78% | 26% |
| The Bastion | 55% | - |
| Full Slough | 40% | 27% |
| Stepped Wing | 45% | 43% |
| Flat Stair | 52% | 38% |
| Long Pincer | 38% | 45% |
| Open Cell | 30% | 29% |
| Long Gallery | 29% | 26% |
| Side Cell | 17% | 40% |
| Tall Gallery | 6% | 31% |

Lines with under 50 games in a seat are rough: The Cell for both, and the Ell and Tall Gallery for player 2.

### Accepted and Declined

Heading matters as much as shape. **Accepted** is when both players set off toward the same empty corner, **Declined** is along opposite walls. Two Sloughs touch within 11 moves 60% of the time when accepted and never when declined. Adding the heading lifts how much of the result the two names explain from 38% to 51% (50,000-position games).

### What to play

- **Player 1:** the Wing is the best or joint best start against almost everything. The exception is a player 2 who runs two straight along the opposite wall, where the Staircase is slightly better.
- **Player 2:** after one edge, stepping in (FU) or running along the opposite wall are level. Running straight at the shared corner costs about half a cell.
- **Player 2 against the Wing:** the Pincer.

### The Pincer trap

A Wing met by a Pincer from the opposite wall looks natural and loses: 0 from 84 in the first games, and about a cell and a quarter down in the explorer. Player 1's only full answer is to turn back into **the Ell**, which holds the balance. That is why the Ell scores so well for player 1: it's a reply, not a plan.

If the Pincer comes toward the same corner instead, the answer is **the Bastion**.

## Tactics

1. **Refuse the cheap cell.** The first capture is usually a mistake: whoever makes it scores 43%, or 36% if it's a single cell. The engine turns down a free first cell about two times in three, but takes three or more about 80% of the time. Closing a loop spends moves your opponent uses to build something bigger.
2. **Play for one big area.** Whoever makes the biggest single capture scores 74%. Areas of 5 or more are 8% of captures but 31% of the points, and the biggest usually lands just before halfway.
3. **Borrow their walls.** Over half of all captures use some of the opponent's line, and 21% use it for at least half the loop. A long straight run is a free wall for the other player, which is what's wrong with the Full Slough.
4. **Don't get shut in.** The first player to run out of moves and skip one scores 31%.
5. **Save your diagonals.** They only open up when you're stuck, and the first player forced into one scores 38%. Later they're routine, about a quarter of all edges.
6. **Early leads mean little.** Whoever is ahead after 20 edges goes on to win only 38% of decided games. It's 66% by 30 and 86% by 50. 36% of winners trailed by 3 or more at some point.

These are patterns in the games, so some of it is losing positions forcing bad moves and not the other way round.

## Is it solvable?

Probably. The search reaches 40 edges deep from the start in 36 seconds, and each two edges more costs 2 to 4 times as much. Set aside for now. `solve.c` picks it up:

```bash
clang -O3 -march=native -o solve solve.c && ./solve 9 28 3000 "40"
```

That's threads, table size (28 is 4 GB; 30 made a 32 GB Mac swap), seconds, then the moves so far as xy dots. Its memory table treats positions with the same edges and areas as equal, which the loop-finding rule very occasionally doesn't, so check a proof by playing it out with `sim.ts`.

## Running it again

```bash
clang -O3 -march=native -o play play.c && ./play 10 20000 50000 4 8 1000 > sp.txt
clang -O3 -march=native -o tree tree.c && ./tree 10 11 22 > tree11.txt
python3 an.py sp.txt
python3 mm.py
```
