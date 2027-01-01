import type { ReceivedRoll, Roll } from "../common/types";
import {
  computeCommitHash,
  computeFinalHash,
  deriveDiceRolls,
  generateSecretHex,
  sortParticipantsByPeerId,
  verifyCommitment,
} from "./crypto";
import type {
  LockedParticipant,
  PeerInfo,
  PeerTransport,
  ProtocolMessage,
  RollAbortEvent,
  RollAbortReason,
  RollCommitMessage,
  RollInitMessage,
  RollLockMessage,
  RollProtocolStatus,
  RollRevealMessage,
} from "./types";

export const DEFAULT_COMMIT_WINDOW_MS = 500;
export const DEFAULT_REVEAL_TIMEOUT_MS = 2000;

export interface DiceProtocolOptions {
  transport: PeerTransport;
  gameId: string;
  getLocalName: () => string;
  commitWindowMs?: number;
  revealTimeoutMs?: number;
  onRollResolved: (roll: ReceivedRoll) => void;
  onRollAborted: (event: RollAbortEvent) => void;
  onStatusChange: (status: RollProtocolStatus) => void;
  onPeersChange: (peers: PeerInfo[]) => void;
}

type SessionPhase = "committing" | "locked" | "resolved" | "aborted";

interface RollSession {
  rollId: string;
  rollerId: string;
  rollerName: string;
  dice: number[];
  mod: number;
  isRoller: boolean;
  phase: SessionPhase;
  localSecret: string | null;
  localCommitHash: string | null;
  commits: Map<string, LockedParticipant>;
  lockedParticipants: LockedParticipant[];
  reveals: Map<string, string>;
  pendingReveals: Map<string, string>;
  commitTimer: ReturnType<typeof setTimeout> | null;
  lockWaitTimer: ReturnType<typeof setTimeout> | null;
  revealTimer: ReturnType<typeof setTimeout> | null;
}

export class DiceProtocol {
  private readonly transport: PeerTransport;
  private readonly gameId: string;
  private readonly getLocalName: () => string;
  private readonly commitWindowMs: number;
  private readonly revealTimeoutMs: number;
  private readonly onRollResolved: (roll: ReceivedRoll) => void;
  private readonly onRollAborted: (event: RollAbortEvent) => void;
  private readonly onStatusChange: (status: RollProtocolStatus) => void;
  private readonly onPeersChange: (peers: PeerInfo[]) => void;

  private readonly peers = new Map<string, string>();
  private readonly sessions = new Map<string, RollSession>();
  private readonly unsubscribers: Array<() => void> = [];
  private destroyed = false;

  constructor(options: DiceProtocolOptions) {
    this.transport = options.transport;
    this.gameId = options.gameId;
    this.getLocalName = options.getLocalName;
    this.commitWindowMs = options.commitWindowMs ?? DEFAULT_COMMIT_WINDOW_MS;
    this.revealTimeoutMs = options.revealTimeoutMs ?? DEFAULT_REVEAL_TIMEOUT_MS;
    this.onRollResolved = options.onRollResolved;
    this.onRollAborted = options.onRollAborted;
    this.onStatusChange = options.onStatusChange;
    this.onPeersChange = options.onPeersChange;

    for (const peerId of this.transport.getConnectedPeerIds()) {
      this.peers.set(peerId, "Anon");
    }

    this.unsubscribers.push(
      this.transport.onMessage((message, senderPeerId) => {
        void this.handleMessage(message, senderPeerId);
      }),
      this.transport.onPeerJoin((peerId) => {
        if (!this.peers.has(peerId)) {
          this.peers.set(peerId, "Anon");
        }
        this.announceName();
        this.emitPeers();
      }),
      this.transport.onPeerLeave((peerId) => {
        if (this.peers.delete(peerId)) {
          this.emitPeers();
        }
      }),
    );

    if (this.peers.size > 0) {
      this.announceName();
      this.emitPeers();
    }
  }

  public announceName(): void {
    if (this.destroyed) {
      return;
    }
    this.transport.broadcast({
      type: "PEER_HELLO",
      peerId: this.transport.selfId,
      peerName: this.getLocalName(),
    });
  }

  public async initiateRoll(dice: readonly number[], mod: number): Promise<void> {
    if (this.destroyed || dice.length === 0) {
      return;
    }

    const rollId = globalThis.crypto.randomUUID();
    const rollerId = this.transport.selfId;
    const rollerName = this.getLocalName();
    const diceCopy = [...dice];
    const secretHex = generateSecretHex();
    const commitHash = await computeCommitHash(secretHex);

    if (this.destroyed) {
      return;
    }

    if (this.transport.getConnectedPeerIds().length === 0) {
      const finalHash = await computeFinalHash(rollId, [{ peerId: rollerId, secret: secretHex }]);
      const values = await deriveDiceRolls(finalHash, diceCopy);
      if (this.destroyed) {
        return;
      }
      this.onRollResolved(this.buildReceivedRoll(rollId, rollerName, diceCopy, values, mod));
      this.onStatusChange({ state: "idle" });
      return;
    }

    const session: RollSession = {
      rollId,
      rollerId,
      rollerName,
      dice: diceCopy,
      mod,
      isRoller: true,
      phase: "committing",
      localSecret: secretHex,
      localCommitHash: commitHash,
      commits: new Map([[rollerId, { peerId: rollerId, peerName: rollerName, commitHash }]]),
      lockedParticipants: [],
      reveals: new Map(),
      pendingReveals: new Map(),
      commitTimer: null,
      lockWaitTimer: null,
      revealTimer: null,
    };

    this.sessions.set(rollId, session);
    this.onStatusChange({ state: "committing", rollId, rollerName });

    this.transport.broadcast({
      type: "ROLL_INIT",
      rollId,
      rollerId,
      rollerName,
      dice: diceCopy,
      mod,
      commitWindowMs: this.commitWindowMs,
    });

    this.transport.broadcast({
      type: "ROLL_COMMIT",
      rollId,
      peerId: rollerId,
      peerName: rollerName,
      commitHash,
    });

    session.commitTimer = setTimeout(() => {
      void this.lockRollerSession(session);
    }, this.commitWindowMs);
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;

    for (const session of this.sessions.values()) {
      this.clearSessionTimers(session);
      session.localSecret = null;
      session.phase = "aborted";
    }
    this.sessions.clear();
    this.peers.clear();

    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }

  private emitPeers(): void {
    const list: PeerInfo[] = [];
    for (const [peerId, name] of this.peers.entries()) {
      list.push({ peerId, name });
    }
    this.onPeersChange(list);
  }

  private async handleMessage(message: ProtocolMessage, senderPeerId: string): Promise<void> {
    if (this.destroyed) {
      return;
    }

    switch (message.type) {
      case "PEER_HELLO": {
        if (senderPeerId !== message.peerId) {
          return;
        }
        this.peers.set(message.peerId, message.peerName || "Anon");
        this.emitPeers();
        return;
      }
      case "ROLL_INIT": {
        if (senderPeerId !== message.rollerId) {
          return;
        }
        await this.handleRollInit(message);
        return;
      }
      case "ROLL_COMMIT": {
        if (senderPeerId !== message.peerId) {
          return;
        }
        this.handleRollCommit(message);
        return;
      }
      case "ROLL_LOCK": {
        if (senderPeerId !== message.rollerId) {
          return;
        }
        await this.handleRollLock(message);
        return;
      }
      case "ROLL_REVEAL": {
        if (senderPeerId !== message.peerId) {
          return;
        }
        await this.handleRollReveal(message);
        return;
      }
    }
  }

  private async handleRollInit(message: RollInitMessage): Promise<void> {
    if (this.sessions.has(message.rollId)) {
      return;
    }

    const secretHex = generateSecretHex();
    const commitHash = await computeCommitHash(secretHex);

    if (this.destroyed || this.sessions.has(message.rollId)) {
      return;
    }

    const localName = this.getLocalName();
    const session: RollSession = {
      rollId: message.rollId,
      rollerId: message.rollerId,
      rollerName: message.rollerName,
      dice: [...message.dice],
      mod: message.mod,
      isRoller: false,
      phase: "committing",
      localSecret: secretHex,
      localCommitHash: commitHash,
      commits: new Map(),
      lockedParticipants: [],
      reveals: new Map(),
      pendingReveals: new Map(),
      commitTimer: null,
      lockWaitTimer: null,
      revealTimer: null,
    };

    this.sessions.set(message.rollId, session);
    this.onStatusChange({
      state: "committing",
      rollId: message.rollId,
      rollerName: message.rollerName,
    });

    this.transport.broadcast({
      type: "ROLL_COMMIT",
      rollId: message.rollId,
      peerId: this.transport.selfId,
      peerName: localName,
      commitHash,
    });

    session.lockWaitTimer = setTimeout(() => {
      if (session.phase !== "committing" || this.destroyed) {
        return;
      }
      const rollerPeer: PeerInfo = {
        peerId: session.rollerId,
        name: session.rollerName,
      };
      this.abortSession(
        session,
        "timeout",
        [rollerPeer],
        `Roll aborted: ${session.rollerName} failed to lock the roll in time.`,
      );
    }, message.commitWindowMs + this.revealTimeoutMs);
  }

  private handleRollCommit(message: RollCommitMessage): void {
    const session = this.sessions.get(message.rollId);
    if (!session?.isRoller || session.phase !== "committing") {
      return;
    }

    if (session.commits.has(message.peerId)) {
      return;
    }

    session.commits.set(message.peerId, {
      peerId: message.peerId,
      peerName: message.peerName,
      commitHash: message.commitHash,
    });
  }

  private async lockRollerSession(session: RollSession): Promise<void> {
    if (this.destroyed || session.phase !== "committing") {
      return;
    }

    session.commitTimer = null;
    const participants = sortParticipantsByPeerId(Array.from(session.commits.values()));
    session.lockedParticipants = participants;
    session.phase = "locked";

    this.transport.broadcast({
      type: "ROLL_LOCK",
      rollId: session.rollId,
      rollerId: this.transport.selfId,
      participants,
    });

    this.onStatusChange({
      state: "revealing",
      rollId: session.rollId,
      rollerName: session.rollerName,
      participantCount: participants.length,
    });

    this.startRevealTimer(session);

    if (session.localSecret !== null) {
      const secret = session.localSecret;
      this.transport.broadcast({
        type: "ROLL_REVEAL",
        rollId: session.rollId,
        peerId: this.transport.selfId,
        secret,
      });
      await this.processReveal(session, this.transport.selfId, secret);
    }

    await this.drainPendingReveals(session);
  }

  private async handleRollLock(message: RollLockMessage): Promise<void> {
    const session = this.sessions.get(message.rollId);
    if (!session || session.isRoller || session.phase !== "committing") {
      return;
    }

    if (session.lockWaitTimer !== null) {
      clearTimeout(session.lockWaitTimer);
      session.lockWaitTimer = null;
    }

    const seenPeerIds = new Set<string>();
    for (const participant of message.participants) {
      if (seenPeerIds.has(participant.peerId)) {
        this.abortSession(
          session,
          "tampering",
          [{ peerId: session.rollerId, name: session.rollerName }],
          `Roll rejected: duplicate participant in ROLL_LOCK from ${session.rollerName}.`,
        );
        return;
      }
      seenPeerIds.add(participant.peerId);
    }

    const selfParticipant = message.participants.find((p) => p.peerId === this.transport.selfId);
    if (selfParticipant && selfParticipant.commitHash !== session.localCommitHash) {
      this.abortSession(
        session,
        "tampering",
        [{ peerId: session.rollerId, name: session.rollerName }],
        `Roll rejected: ${session.rollerName} altered your commitment in ROLL_LOCK.`,
      );
      return;
    }

    session.lockedParticipants = sortParticipantsByPeerId(message.participants);
    session.phase = "locked";

    this.onStatusChange({
      state: "revealing",
      rollId: session.rollId,
      rollerName: session.rollerName,
      participantCount: session.lockedParticipants.length,
    });

    this.startRevealTimer(session);

    if (selfParticipant && session.localSecret !== null) {
      const secret = session.localSecret;
      this.transport.broadcast({
        type: "ROLL_REVEAL",
        rollId: session.rollId,
        peerId: this.transport.selfId,
        secret,
      });
      await this.processReveal(session, this.transport.selfId, secret);
    }

    await this.drainPendingReveals(session);
  }

  private async handleRollReveal(message: RollRevealMessage): Promise<void> {
    const session = this.sessions.get(message.rollId);
    if (!session) {
      return;
    }

    // In a WebRTC mesh, a peer's ROLL_REVEAL can arrive before the roller's ROLL_LOCK.
    if (session.phase === "committing") {
      if (!session.pendingReveals.has(message.peerId)) {
        session.pendingReveals.set(message.peerId, message.secret);
      }
      return;
    }

    if (session.phase !== "locked") {
      return;
    }

    await this.processReveal(session, message.peerId, message.secret);
  }

  private async drainPendingReveals(session: RollSession): Promise<void> {
    if (session.pendingReveals.size === 0) {
      return;
    }
    const entries = Array.from(session.pendingReveals.entries());
    session.pendingReveals.clear();
    for (const [peerId, secret] of entries) {
      if (session.phase !== "locked" || this.destroyed) {
        return;
      }
      await this.processReveal(session, peerId, secret);
    }
  }

  private async processReveal(session: RollSession, peerId: string, secret: string): Promise<void> {
    if (session.phase !== "locked" || this.destroyed) {
      return;
    }

    const participant = session.lockedParticipants.find((p) => p.peerId === peerId);
    if (!participant || session.reveals.has(peerId)) {
      return;
    }

    const isValid = await verifyCommitment(secret, participant.commitHash);
    if (session.phase !== "locked" || this.destroyed) {
      return;
    }

    if (!isValid) {
      this.abortSession(
        session,
        "tampering",
        [{ peerId: participant.peerId, name: participant.peerName }],
        `Tampering detected: ${participant.peerName} revealed a secret that does not match their commitment.`,
      );
      return;
    }

    session.reveals.set(peerId, secret);

    if (session.reveals.size === session.lockedParticipants.length) {
      await this.resolveSession(session);
    }
  }

  private async resolveSession(session: RollSession): Promise<void> {
    if (session.phase !== "locked" || this.destroyed) {
      return;
    }

    session.phase = "resolved";
    this.clearSessionTimers(session);
    session.localSecret = null;

    const revealEntries = session.lockedParticipants.map((participant) => ({
      peerId: participant.peerId,
      secret: session.reveals.get(participant.peerId) ?? "",
    }));

    const finalHash = await computeFinalHash(session.rollId, revealEntries);
    const values = await deriveDiceRolls(finalHash, session.dice);
    if (this.destroyed) {
      return;
    }

    this.onRollResolved(this.buildReceivedRoll(session.rollId, session.rollerName, session.dice, values, session.mod));
    this.onStatusChange({ state: "idle" });
  }

  private startRevealTimer(session: RollSession): void {
    session.revealTimer = setTimeout(() => {
      if (session.phase !== "locked" || this.destroyed) {
        return;
      }

      const missingPeers: PeerInfo[] = session.lockedParticipants
        .filter((participant) => !session.reveals.has(participant.peerId))
        .map((participant) => ({ peerId: participant.peerId, name: participant.peerName }));

      const names = missingPeers.map((peer) => peer.name).join(", ");
      this.abortSession(
        session,
        "timeout",
        missingPeers,
        `Roll aborted: ${names} failed to reveal within ${this.revealTimeoutMs}ms.`,
      );
    }, this.revealTimeoutMs);
  }

  private abortSession(
    session: RollSession,
    reason: RollAbortReason,
    offendingPeers: PeerInfo[],
    message: string,
  ): void {
    if (session.phase === "aborted" || session.phase === "resolved") {
      return;
    }

    session.phase = "aborted";
    this.clearSessionTimers(session);
    session.localSecret = null;

    const event: RollAbortEvent = {
      rollId: session.rollId,
      reason,
      offendingPeers,
      message,
    };

    this.onRollAborted(event);
    this.onStatusChange({
      state: "error",
      rollId: session.rollId,
      reason,
      offendingPeers,
      message,
    });
  }

  private clearSessionTimers(session: RollSession): void {
    if (session.commitTimer !== null) {
      clearTimeout(session.commitTimer);
      session.commitTimer = null;
    }
    if (session.lockWaitTimer !== null) {
      clearTimeout(session.lockWaitTimer);
      session.lockWaitTimer = null;
    }
    if (session.revealTimer !== null) {
      clearTimeout(session.revealTimer);
      session.revealTimer = null;
    }
  }

  private buildReceivedRoll(
    rollId: string,
    rollerName: string,
    dice: readonly number[],
    values: readonly number[],
    mod: number,
  ): ReceivedRoll {
    const roll: Roll[] = dice.map((d, index) => ({
      id: `${rollId}-${index}`,
      d,
      value: values[index],
    }));
    const diceSum = values.reduce((acc, value) => acc + value, 0);
    return {
      game: this.gameId,
      name: rollerName,
      roll,
      mod,
      total: diceSum + mod,
    };
  }
}
