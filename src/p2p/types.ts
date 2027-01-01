import { isValidHex64 } from "./crypto";

export interface RollInitMessage {
  type: "ROLL_INIT";
  rollId: string;
  rollerId: string;
  rollerName: string;
  dice: number[];
  mod: number;
  commitWindowMs: number;
}

export interface RollCommitMessage {
  type: "ROLL_COMMIT";
  rollId: string;
  peerId: string;
  peerName: string;
  commitHash: string;
}

export interface LockedParticipant {
  peerId: string;
  peerName: string;
  commitHash: string;
}

export interface RollLockMessage {
  type: "ROLL_LOCK";
  rollId: string;
  rollerId: string;
  participants: LockedParticipant[];
}

export interface RollRevealMessage {
  type: "ROLL_REVEAL";
  rollId: string;
  peerId: string;
  secret: string;
}

export interface PeerHelloMessage {
  type: "PEER_HELLO";
  peerId: string;
  peerName: string;
}

export type ProtocolMessage =
  | RollInitMessage
  | RollCommitMessage
  | RollLockMessage
  | RollRevealMessage
  | PeerHelloMessage;

export interface PeerInfo {
  peerId: string;
  name: string;
}

export type RollAbortReason = "tampering" | "timeout";

export interface RollAbortEvent {
  rollId: string;
  reason: RollAbortReason;
  offendingPeers: PeerInfo[];
  message: string;
}

export type RollProtocolStatus =
  | { state: "idle" }
  | { state: "committing"; rollId: string; rollerName: string }
  | { state: "revealing"; rollId: string; rollerName: string; participantCount: number }
  | {
      state: "error";
      rollId: string;
      reason: RollAbortReason;
      offendingPeers: PeerInfo[];
      message: string;
    };

export interface PeerTransport {
  readonly selfId: string;
  getConnectedPeerIds(): string[];
  broadcast(message: ProtocolMessage): void;
  onMessage(handler: (message: ProtocolMessage, senderPeerId: string) => void): () => void;
  onPeerJoin(handler: (peerId: string) => void): () => void;
  onPeerLeave(handler: (peerId: string) => void): () => void;
  destroy(): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isValidDiceArray(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) {
    return false;
  }
  return value.every((die) => typeof die === "number" && Number.isInteger(die) && die >= 2 && die <= 0xffff_ffff);
}

function isLockedParticipant(value: unknown): value is LockedParticipant {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isNonEmptyString(value.peerId) &&
    typeof value.peerName === "string" &&
    typeof value.commitHash === "string" &&
    isValidHex64(value.commitHash)
  );
}

export function isProtocolMessage(value: unknown): value is ProtocolMessage {
  if (!isRecord(value) || typeof value.type !== "string") {
    return false;
  }

  switch (value.type) {
    case "ROLL_INIT":
      return (
        isNonEmptyString(value.rollId) &&
        isNonEmptyString(value.rollerId) &&
        typeof value.rollerName === "string" &&
        isValidDiceArray(value.dice) &&
        typeof value.mod === "number" &&
        Number.isFinite(value.mod) &&
        typeof value.commitWindowMs === "number" &&
        Number.isFinite(value.commitWindowMs) &&
        value.commitWindowMs > 0
      );
    case "ROLL_COMMIT":
      return (
        isNonEmptyString(value.rollId) &&
        isNonEmptyString(value.peerId) &&
        typeof value.peerName === "string" &&
        typeof value.commitHash === "string" &&
        isValidHex64(value.commitHash)
      );
    case "ROLL_LOCK":
      return (
        isNonEmptyString(value.rollId) &&
        isNonEmptyString(value.rollerId) &&
        Array.isArray(value.participants) &&
        value.participants.length > 0 &&
        value.participants.every(isLockedParticipant)
      );
    case "ROLL_REVEAL":
      return (
        isNonEmptyString(value.rollId) &&
        isNonEmptyString(value.peerId) &&
        typeof value.secret === "string" &&
        isValidHex64(value.secret)
      );
    case "PEER_HELLO":
      return isNonEmptyString(value.peerId) && typeof value.peerName === "string";
    default:
      return false;
  }
}
