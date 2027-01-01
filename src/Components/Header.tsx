import { useAtom, useAtomValue } from "jotai";
import type { ReactElement } from "react";
import { useParams } from "react-router-dom";
import { connectedPeersAtom, inGameAtom, myNameAtom } from "../atoms";
import type { ReceivedRoll } from "../common/types";
import { promptForName } from "../utils/helpers";

function showHistory(history: ReceivedRoll[]) {
  if (history.length > 0) {
    let output = "";
    for (const historicRoll of history) {
      output += `${historicRoll.name}: ${historicRoll.roll.reduce((acc, cur) => acc + cur.value, 0)} + ${
        historicRoll.mod
      } (${historicRoll.total})\n`;
    }
    return output;
  }
  return "No rolls recorded yet";
}

function Header({ rollHistory }: { rollHistory: ReceivedRoll[] }): ReactElement {
  const [myName, setMyName] = useAtom(myNameAtom);
  const inGame = useAtomValue(inGameAtom);
  const { gameId } = useParams();
  const activeGame = gameId ?? inGame;
  const connectedPeers = useAtomValue(connectedPeersAtom);

  const peerTooltip =
    connectedPeers.length > 0
      ? `Connected peers: ${connectedPeers.map((peer) => peer.name).join(", ")}`
      : "Solo (waiting for peers)";

  async function handleShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "D&D Dice",
          url: `${window.location.origin}/${activeGame}`,
        });
        alert("Link sent!");
      } catch (err) {
        console.error(`Failed to send! ${err}`);
      }
    } else {
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/${activeGame}`);
        alert("Link copied to clipboard");
      } catch (err) {
        alert(`Failed to share or copy! ${err}`);
      }
    }
  }

  return (
    <header className="header">
      <div className="header-brand">
        <img src="/logo192.png" alt="Dice logo" className="header-logo" />
        <h1 className="header-text h1" data-testid="heading">
          D&amp;D
          <span className="highlight">Dice</span>
          {activeGame ? ` - ${activeGame}` : ""}
        </h1>
      </div>
      <div className="header-actions">
        {activeGame && (
          <span className="peer-badge" data-testid="peer-count" title={peerTooltip}>
            <span className="peer-badge-dot" aria-hidden="true" />
            {connectedPeers.length + 1} online
          </span>
        )}
        <button
          type="button"
          className="btn btn--subtle"
          data-testid="change-name"
          onClick={() => {
            const newName = promptForName(myName) ?? myName;
            if (newName !== null) {
              setMyName(newName);
            }
          }}
        >
          {myName}
        </button>
        <button
          type="button"
          className="btn btn--subtle"
          data-testid="roll-history"
          onClick={() => alert(showHistory(rollHistory))}
        >
          Roll History
        </button>
        {activeGame && (
          <button
            type="button"
            className="btn btn--subtle btn--icon"
            data-testid="share-link"
            aria-label="Share room link"
            onClick={handleShare}
          >
            🔗
          </button>
        )}
        <a href="/" className="header-leave-link">
          <button type="button" className="btn btn--ghost" data-testid="leave-game">
            {activeGame && `Leave ${activeGame}`}
            {!activeGame && "Enter Game"}
          </button>
        </a>
      </div>
    </header>
  );
}

export default Header;
