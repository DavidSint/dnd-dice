import { useAtomValue, useSetAtom } from "jotai";
import type { ReactElement } from "react";
import { rollExecutorAtom, savedRollsAtom } from "../atoms";
import type { SavedRoll } from "../common/types";
import { filterSavedRolls } from "../utils/helpers";

function SavedRollButton({ savedRoll }: { savedRoll: SavedRoll }): ReactElement {
  const rollExecutor = useAtomValue(rollExecutorAtom);
  const savedRolls = useAtomValue(savedRollsAtom);
  const setSavedRolls = useSetAtom(savedRollsAtom);

  return (
    <button
      type="button"
      className="filterScroller-item"
      tabIndex={0}
      data-testid={`saved-roll-${savedRoll.name}`}
      disabled={!rollExecutor}
      onClick={() => {
        if (rollExecutor) {
          void rollExecutor(savedRoll.dice, savedRoll.mod);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        const updatedRolls = filterSavedRolls({ id: savedRoll.id, savedRolls });
        setSavedRolls(updatedRolls);
      }}
    >
      {savedRoll.name}
    </button>
  );
}

export default SavedRollButton;
