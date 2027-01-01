import confetti from "canvas-confetti";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { type ReactElement, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  inGameAtom,
  latestRollAtom,
  modAtom,
  plannedDiceAtom,
  rollProtocolStatusAtom,
  rollsAtom,
  savedRollsAtom,
} from "../atoms";
import { Dice, DiceRoll, DiceTotal, Header, ModButton, RollButton, SaveButton, SavedRollButton } from "../Components";
import type { ReceivedRoll, SavedRoll } from "../common/types";
import { useP2PDiceRoom } from "../hooks/useP2PDiceRoom";

const dice = [4, 6, 8, 10, 12, 20, 100];

function randomInRange(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

function ProtocolStatusBanner(): ReactElement | null {
  const [status, setStatus] = useAtom(rollProtocolStatusAtom);

  if (status.state === "idle") {
    return null;
  }

  if (status.state === "committing") {
    return (
      <div className="protocol-banner protocol-banner--info" data-testid="protocol-status" role="status">
        Collecting peer commitments for {status.rollerName}&apos;s roll...
      </div>
    );
  }

  if (status.state === "revealing") {
    return (
      <div className="protocol-banner protocol-banner--info" data-testid="protocol-status" role="status">
        Verifying reveals from {status.participantCount} peers...
      </div>
    );
  }

  return (
    <div className="protocol-banner protocol-banner--error" data-testid="protocol-status" role="alert">
      <span>{status.message}</span>
      <button
        type="button"
        className="protocol-banner-dismiss"
        data-testid="dismiss-protocol-error"
        onClick={() => setStatus({ state: "idle" })}
      >
        Dismiss
      </button>
    </div>
  );
}

export default function Page(): ReactElement {
  useP2PDiceRoom();

  const inGame = useAtomValue(inGameAtom);
  const savedRolls = useAtomValue(savedRollsAtom);
  const rolls = useAtomValue(rollsAtom);
  const plannedDice = useAtomValue(plannedDiceAtom);
  const latestRoll = useAtomValue(latestRollAtom);

  const setRolls = useSetAtom(rollsAtom);
  const setMod = useSetAtom(modAtom);
  const setInGame = useSetAtom(inGameAtom);

  const [rollHistory, setRollHistory] = useState<ReceivedRoll[]>([]);

  useEffect(() => {
    if (latestRoll !== null) {
      setRolls(latestRoll.roll);
      setMod(latestRoll.mod);
      let interval: ReturnType<typeof setInterval> | undefined;
      // If the roll contains a natural max roll, show confetti on the page!
      if (latestRoll.roll.filter((roll) => roll.d === roll.value).length > 0) {
        const duration = 1 * 1000;
        const animationEnd = Date.now() + duration;
        const defaults = {
          startVelocity: 30,
          spread: 360,
          ticks: 60,
          zIndex: 0,
        };

        interval = setInterval(() => {
          const timeLeft = animationEnd - Date.now();

          if (timeLeft <= 0) {
            return clearInterval(interval);
          }

          const particleCount = 50 * (timeLeft / duration);

          confetti({
            ...defaults,
            particleCount,
            origin: {
              x: randomInRange(0.1, 0.3),
              y: Math.random() - 0.2,
            },
          });
          confetti({
            ...defaults,
            particleCount,
            origin: {
              x: randomInRange(0.7, 0.9),
              y: Math.random() - 0.2,
            },
          });
        }, 250);
      }
      setRollHistory((prev) => [latestRoll, ...prev].slice(0, 10));
      return () => {
        if (interval) {
          clearInterval(interval);
        }
      };
    }
  }, [latestRoll, setRolls, setMod]);

  const { gameId } = useParams();

  useEffect(() => {
    if (gameId) {
      setInGame(gameId);
      document.title = `D&D Dice - ${gameId}`;
    }
  }, [gameId, setInGame]);

  return (
    <>
      <Header rollHistory={rollHistory} />
      <ProtocolStatusBanner />

      <div className="container">
        <main className="main">
          <div className="filterScroller">
            <div className="filterScroller-container">
              {inGame &&
                savedRolls.map((savedRoll: SavedRoll) => <SavedRollButton key={savedRoll.id} savedRoll={savedRoll} />)}
            </div>
          </div>
          <div className="diceTotal">{rolls && <DiceTotal />}</div>
          <div className="diceGrid">{rolls && <DiceRoll />}</div>
          <div className="main-footer" tabIndex={-1}>
            <div className="dice">
              {dice.map((die) => (
                <Dice key={`D${die}`} die={die} />
              ))}
            </div>
            <div style={{ height: "10px" }}>{inGame && <ModButton />}</div>
            <div style={{ height: "10px" }}>{plannedDice.length > 0 && <RollButton />}</div>
            <div style={{ height: "10px" }}>{inGame && <SaveButton />}</div>
          </div>
        </main>
      </div>
    </>
  );
}
