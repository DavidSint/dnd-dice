import { useAtomValue } from "jotai";
import type { ReactElement } from "react";
import { myModAtom, plannedDiceAtom, rollExecutorAtom } from "../atoms";
import { rollPlannedDice } from "../utils/helpers";

export default function RollButton(): ReactElement {
  const plannedDice = useAtomValue(plannedDiceAtom);
  const myMod = useAtomValue(myModAtom);
  const rollExecutor = useAtomValue(rollExecutorAtom);

  return (
    <button
      type="button"
      className="btn btn--primary roll"
      tabIndex={0}
      data-testid="roll"
      disabled={!rollExecutor}
      onClick={() => {
        rollPlannedDice({
          rollExecutor,
          plannedDice,
          mod: myMod,
        });
      }}
    >
      Roll
    </button>
  );
}
