import { describe, expect, it } from "vitest";
import { localSeats } from "./types";

describe("localSeats", () => {
  it("gives every CPU a name of its own", () => {
    const names = (players: number) => localSeats("cpu", 2, players).map((s) => s.name);
    expect(names(2)).toEqual(["You", "Paul"]);
    expect(names(4)).toEqual(["You", "Paul", "Linda", "Denny"]);
  });

  it("numbers the players when passing it round", () => {
    expect(localSeats("hotseat", 2, 3).map((s) => s.name)).toEqual(["Player 1", "Player 2", "Player 3"]);
  });
});
