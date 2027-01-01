import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import type { PlannedDie, ReceivedRoll, Roll, SavedRoll } from "./common/types";
import type { PeerInfo, RollProtocolStatus } from "./p2p/types";

export type RollExecutor = (dice: number[], mod: number) => Promise<void>;

// Persisted State Atoms
export const myNameAtom = atomWithStorage<string>("name", "Anon");
export const savedRollsAtom = atomWithStorage<SavedRoll[]>("savedRolls", []);

// Game State Atoms
export const inGameAtom = atom<string>("");
export const rollsAtom = atom<Roll[]>([]);
export const modAtom = atom<number>(0);
export const plannedDiceAtom = atom<PlannedDie[]>([]);
export const myModAtom = atom<number>(0);
export const latestRollAtom = atom<ReceivedRoll | null>(null);

// P2P State Atoms
export const connectedPeersAtom = atom<PeerInfo[]>([]);
export const rollProtocolStatusAtom = atom<RollProtocolStatus>({ state: "idle" });
export const rollExecutorAtom = atom<RollExecutor | null>(null);
