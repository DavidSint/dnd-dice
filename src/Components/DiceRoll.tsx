import { useAtomValue } from "jotai";
import type { CSSProperties, ReactElement } from "react";
import { rollsAtom } from "../atoms";
import DieShape from "./DieShape";

function DiceRoll(): ReactElement {
  const rolls = useAtomValue(rollsAtom);
  return (
    <>
      {rolls.map((roll, index) => {
        const isMax = roll.value === roll.d;
        const isMin = roll.value === 1;
        const stateClass = isMax ? "die--max" : isMin ? "die--min" : "";
        const shapeClass = roll.d === 4 ? "die--d4" : "";
        const dieStyle = { "--die-index": Math.min(index, 8) } as CSSProperties;

        return (
          <div className={`die die-${roll.d} ${stateClass} ${shapeClass}`.trim()} key={roll.id} style={dieStyle}>
            <DieShape die={roll.d} className="die-shape" />
            <div className="die-content">
              <span className="die-label">D{roll.d}</span>
              <p className="die-result">{roll.value || "-"}</p>
            </div>
          </div>
        );
      })}
    </>
  );
}

export default DiceRoll;
