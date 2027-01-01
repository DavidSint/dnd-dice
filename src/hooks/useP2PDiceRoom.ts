import { useAtomValue, useSetAtom } from "jotai";
import { useEffect, useRef } from "react";
import {
  connectedPeersAtom,
  inGameAtom,
  latestRollAtom,
  myNameAtom,
  rollExecutorAtom,
  rollProtocolStatusAtom,
  rollsAtom,
} from "../atoms";
import { DiceProtocol } from "../p2p/protocol";
import { createTrysteroTransport } from "../p2p/transport";
import type { PeerTransport } from "../p2p/types";

export function useP2PDiceRoom(): void {
  const inGame = useAtomValue(inGameAtom);
  const myName = useAtomValue(myNameAtom);

  const setLatestRoll = useSetAtom(latestRollAtom);
  const setRolls = useSetAtom(rollsAtom);
  const setConnectedPeers = useSetAtom(connectedPeersAtom);
  const setRollProtocolStatus = useSetAtom(rollProtocolStatusAtom);
  const setRollExecutor = useSetAtom(rollExecutorAtom);

  const nameRef = useRef(myName);
  const protocolRef = useRef<DiceProtocol | null>(null);

  useEffect(() => {
    nameRef.current = myName;
    protocolRef.current?.announceName();
  }, [myName]);

  useEffect(() => {
    if (!inGame) {
      return;
    }

    let cancelled = false;
    let transport: PeerTransport | null = null;
    let protocol: DiceProtocol | null = null;

    void createTrysteroTransport(inGame)
      .then((createdTransport) => {
        if (cancelled) {
          createdTransport.destroy();
          return;
        }
        transport = createdTransport;
        protocol = new DiceProtocol({
          transport: createdTransport,
          gameId: inGame,
          getLocalName: () => nameRef.current || "Anon",
          onRollResolved: (roll) => {
            setLatestRoll(roll);
          },
          onRollAborted: () => {},
          onStatusChange: (status) => {
            setRollProtocolStatus(status);
          },
          onPeersChange: (peers) => {
            setConnectedPeers(peers);
          },
        });
        protocolRef.current = protocol;
        const activeProtocol = protocol;
        setRollExecutor(() => (dice: number[], mod: number) => activeProtocol.initiateRoll(dice, mod));
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          console.error("Failed to initialize P2P room", err);
        }
      });

    return () => {
      cancelled = true;
      protocolRef.current = null;
      protocol?.destroy();
      transport?.destroy();
      setRollExecutor(null);
      setConnectedPeers([]);
      setRollProtocolStatus({ state: "idle" });
      setRolls([]);
      setLatestRoll(null);
    };
  }, [inGame, setConnectedPeers, setLatestRoll, setRollExecutor, setRollProtocolStatus, setRolls]);
}
