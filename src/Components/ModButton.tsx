import { useAtom } from "jotai";
import type { ReactElement } from "react";
import { myModAtom } from "../atoms";

function ModButton(): ReactElement {
  const [myMod, setMyMod] = useAtom(myModAtom);
  return (
    <button
      type="button"
      className="btn btn--secondary mod"
      tabIndex={0}
      onContextMenu={(e) => {
        e.preventDefault();
        setMyMod(0);
      }}
      data-testid="mod"
      onClick={() => {
        const modifier = prompt("Please enter a modifier");
        if (modifier !== null) {
          const parsed = Number.parseInt(modifier, 10);
          if (!Number.isNaN(parsed)) {
            setMyMod(parsed);
          }
        }
      }}
    >
      {myMod > 0 ? `+${myMod}` : myMod || "+/-"}
    </button>
  );
}

export default ModButton;
