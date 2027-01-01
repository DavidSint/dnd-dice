import { useAtom, useAtomValue } from "jotai";
import type { ReactElement } from "react";
import { myModAtom, plannedDiceAtom, savedRollsAtom } from "../atoms";

function SaveButton(): ReactElement | null {
  const myMod = useAtomValue(myModAtom);
  const dice = useAtomValue(plannedDiceAtom);
  const [savedRolls, setSavedRolls] = useAtom(savedRollsAtom);
  if (dice.length <= 0) {
    return null;
  }
  return (
    <button
      type="button"
      className="btn btn--secondary save"
      tabIndex={0}
      data-testid="save"
      onClick={() => {
        const saveName = prompt("Please enter a name for this type of roll");
        if (saveName) {
          const newSavedRoll = {
            id: `${saveName}@${Date.now()}`,
            name: saveName,
            mod: myMod || 0,
            dice: dice ? dice.flatMap((die) => [...Array(die.count)].map(() => die.d)) : [],
          };
          setSavedRolls([...savedRolls, newSavedRoll]);
        }
      }}
    >
      Save As
    </button>
  );
}

export default SaveButton;
