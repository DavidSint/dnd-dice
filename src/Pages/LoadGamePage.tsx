import { useSetAtom } from "jotai";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { modAtom } from "../atoms";
import { Header } from "../Components";

export default function LoadGamePage() {
  const setMod = useSetAtom(modAtom);
  const navigate = useNavigate();

  useEffect(() => {
    setMod(0);
    let gameId = prompt("Please enter a game ID", "");
    while (!gameId) {
      gameId = prompt("You must enter a game ID. Please enter a game ID or close the tab/window.", "");
    }
    if (gameId !== null && gameId !== "") {
      navigate(`/${gameId.trim()}`);
    }
  }, [navigate, setMod]);

  return (
    <>
      <Header rollHistory={[]} />

      <main className="workspace">
        <section className="tray" aria-label="Dice tray">
          <div className="diceTotal" />
          <div className="diceGrid" />
        </section>
        <section className="control-dock" aria-label="Dice controls" />
      </main>
    </>
  );
}
