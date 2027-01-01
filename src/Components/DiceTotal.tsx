import { useAtomValue } from "jotai";
import type { ReactElement } from "react";
import { latestRollAtom, modAtom, rollsAtom } from "../atoms";

function DiceTotal(): ReactElement {
  const rolls = useAtomValue(rollsAtom);
  const mod = useAtomValue(modAtom);
  const latestRoll = useAtomValue(latestRollAtom);

  const totalText = rolls.length > 0 ? `Total:${rolls.map((roll) => roll.value).reduce((a, b) => a + b) + mod}` : "";

  return (
    <>
      <span className="diceTotal-meta">{latestRoll ? `Name: ${latestRoll.name}` : ""}</span>
      <span className="diceTotal-meta">{mod ? `Mod: ${mod > 0 ? `+${mod}` : mod}` : ""}</span>
      <strong className="diceTotal-value" data-testid="roll-result-total">
        {totalText}
      </strong>
    </>
  );
}

export default DiceTotal;
