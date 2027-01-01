import { useAtom, useAtomValue } from "jotai";
import type { ReactElement } from "react";
import { inGameAtom, plannedDiceAtom } from "../atoms";
import type { PlannedDie } from "../common/types";
import DieShape from "./DieShape";

function Dice({ die }: { die: number }): ReactElement {
  const inGame = useAtomValue(inGameAtom);
  const [prePlannedDice, setPlannedDice] = useAtom(plannedDiceAtom);

  function addDie(d: number) {
    const plannedDice = [...prePlannedDice];
    const preExistDieIndex = plannedDice.findIndex((plan) => plan.d === d);
    if (preExistDieIndex === -1) {
      plannedDice.push({
        d,
        count: 1,
      });
    } else {
      plannedDice[preExistDieIndex] = {
        d,
        count: plannedDice[preExistDieIndex].count + 1,
      };
    }
    setPlannedDice(plannedDice);
  }

  function removeDie(d: number) {
    const plannedDice = [...prePlannedDice];
    const preExistDieIndex = plannedDice.findIndex((plan) => plan.d === d);
    if (preExistDieIndex !== -1) {
      plannedDice[preExistDieIndex] = {
        d,
        count: plannedDice[preExistDieIndex].count - 1,
      };
      if (plannedDice[preExistDieIndex].count < 1) {
        plannedDice.splice(preExistDieIndex, 1);
      }
    }
    setPlannedDice(plannedDice);
  }

  const dCount = prePlannedDice.find((d: PlannedDie) => d.d === die)?.count || 0;

  return (
    <>
      {inGame && (
        <button
          className={`dice-item ${dCount > 0 ? "dice-item--selected" : ""}`}
          type="button"
          tabIndex={0}
          aria-label={`Add D${die} (right-click to remove)`}
          data-testid={`D${die}`}
          onClick={() => addDie(die)}
          onContextMenu={(e) => {
            e.preventDefault();
            removeDie(die);
          }}
        >
          <DieShape die={die} className="dice-shape" />
          <span className={`dice-text ${die === 4 ? "dice-text--d4" : ""}`} aria-hidden="true">
            {`D${die}`}
          </span>
          {dCount !== 0 && <span className="dice-badge">{dCount}</span>}
        </button>
      )}
    </>
  );
}

export default Dice;
