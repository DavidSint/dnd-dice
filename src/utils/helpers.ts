import type { RollExecutor } from "../atoms";
import type { PlannedDie, SavedRoll } from "../common/types";

export function promptForName(currentName: string): string | null {
  const name = prompt("Please enter your character name", currentName || "Anon");
  if (name !== null && name !== "") {
    return name;
  }
  return null;
}

interface RollPlannedDiceArgs {
  rollExecutor: RollExecutor | null;
  plannedDice: PlannedDie[];
  mod: number;
}
export function rollPlannedDice({ rollExecutor, plannedDice, mod }: RollPlannedDiceArgs): void {
  if (!rollExecutor) {
    return;
  }
  const dice = plannedDice.flatMap((die) => [...Array(die.count)].map(() => die.d));
  void rollExecutor(dice, mod);
}

interface FilterSavedRollsArgs {
  id: string;
  savedRolls: SavedRoll[];
}
export function filterSavedRolls({ id, savedRolls }: FilterSavedRollsArgs): SavedRoll[] {
  return savedRolls.filter((save: SavedRoll) => save.id !== id);
}
