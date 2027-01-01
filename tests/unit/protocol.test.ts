import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReceivedRoll } from "../../src/common/types";
import { DiceProtocol } from "../../src/p2p/protocol";
import type { PeerInfo, PeerTransport, ProtocolMessage, RollAbortEvent, RollProtocolStatus } from "../../src/p2p/types";

interface ScheduledDelivery {
  from: string;
  to: string;
  message: ProtocolMessage;
}

class MockMesh {
  private readonly peers = new Map<string, MockPeerTransport>();
  public intercept?: (delivery: ScheduledDelivery, deliver: (msg: ProtocolMessage) => void) => void;

  public createPeer(peerId: string): MockPeerTransport {
    const transport = new MockPeerTransport(peerId, this);
    for (const [existingId, existingTransport] of this.peers.entries()) {
      existingTransport.notifyJoin(peerId);
      transport.notifyJoin(existingId);
    }
    this.peers.set(peerId, transport);
    return transport;
  }

  public removePeer(peerId: string): void {
    this.peers.delete(peerId);
    for (const peer of this.peers.values()) {
      peer.notifyLeave(peerId);
    }
  }

  public getConnectedPeerIds(selfId: string): string[] {
    return Array.from(this.peers.keys()).filter((id) => id !== selfId);
  }

  public broadcast(fromPeerId: string, message: ProtocolMessage): void {
    for (const [targetId, targetTransport] of this.peers.entries()) {
      if (targetId === fromPeerId) {
        continue;
      }
      const deliver = (msg: ProtocolMessage) => {
        targetTransport.deliverMessage(msg, fromPeerId);
      };
      if (this.intercept) {
        this.intercept({ from: fromPeerId, to: targetId, message }, deliver);
      } else {
        deliver(message);
      }
    }
  }
}

class MockPeerTransport implements PeerTransport {
  public readonly selfId: string;
  private readonly mesh: MockMesh;
  private readonly messageHandlers = new Set<(message: ProtocolMessage, senderPeerId: string) => void>();
  private readonly joinHandlers = new Set<(peerId: string) => void>();
  private readonly leaveHandlers = new Set<(peerId: string) => void>();

  constructor(selfId: string, mesh: MockMesh) {
    this.selfId = selfId;
    this.mesh = mesh;
  }

  public getConnectedPeerIds(): string[] {
    return this.mesh.getConnectedPeerIds(this.selfId);
  }

  public broadcast(message: ProtocolMessage): void {
    this.mesh.broadcast(this.selfId, message);
  }

  public onMessage(handler: (message: ProtocolMessage, senderPeerId: string) => void): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  public onPeerJoin(handler: (peerId: string) => void): () => void {
    this.joinHandlers.add(handler);
    return () => this.joinHandlers.delete(handler);
  }

  public onPeerLeave(handler: (peerId: string) => void): () => void {
    this.leaveHandlers.add(handler);
    return () => this.leaveHandlers.delete(handler);
  }

  public destroy(): void {
    this.mesh.removePeer(this.selfId);
    this.messageHandlers.clear();
    this.joinHandlers.clear();
    this.leaveHandlers.clear();
  }

  public deliverMessage(message: ProtocolMessage, senderPeerId: string): void {
    for (const handler of this.messageHandlers) {
      handler(message, senderPeerId);
    }
  }

  public notifyJoin(peerId: string): void {
    for (const handler of this.joinHandlers) {
      handler(peerId);
    }
  }

  public notifyLeave(peerId: string): void {
    for (const handler of this.leaveHandlers) {
      handler(peerId);
    }
  }
}

interface TestPeer {
  id: string;
  name: string;
  transport: MockPeerTransport;
  protocol: DiceProtocol;
  resolved: ReceivedRoll[];
  aborted: RollAbortEvent[];
  statuses: RollProtocolStatus[];
  peers: PeerInfo[];
}

function setupPeer(mesh: MockMesh, id: string, name: string, commitWindowMs = 500, revealTimeoutMs = 2000): TestPeer {
  const transport = mesh.createPeer(id);
  const resolved: ReceivedRoll[] = [];
  const aborted: RollAbortEvent[] = [];
  const statuses: RollProtocolStatus[] = [];
  const peers: PeerInfo[] = [];

  const protocol = new DiceProtocol({
    transport,
    gameId: "test-game",
    getLocalName: () => name,
    commitWindowMs,
    revealTimeoutMs,
    onRollResolved: (roll) => resolved.push(roll),
    onRollAborted: (event) => aborted.push(event),
    onStatusChange: (status) => statuses.push(status),
    onPeersChange: (nextPeers) => {
      peers.length = 0;
      peers.push(...nextPeers);
    },
  });

  return { id, name, transport, protocol, resolved, aborted, statuses, peers };
}

async function flushAsync(rounds = 4): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
  }
}

describe("DiceProtocol (Timed Commit-Reveal)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves solo rolls immediately without waiting for commitWindowMs", async () => {
    const mesh = new MockMesh();
    const alice = setupPeer(mesh, "peer-a", "Alice", 500, 2000);

    await alice.protocol.initiateRoll([20, 6], 3);

    expect(alice.resolved).toHaveLength(1);
    expect(alice.resolved[0].name).toBe("Alice");
    expect(alice.resolved[0].mod).toBe(3);
    expect(alice.resolved[0].roll).toHaveLength(2);
    expect(alice.aborted).toHaveLength(0);

    alice.protocol.destroy();
  });

  it("resolves identically across 3 peers in the happy path", async () => {
    const mesh = new MockMesh();
    const alice = setupPeer(mesh, "peer-a", "Alice");
    const bob = setupPeer(mesh, "peer-b", "Bob");
    const carol = setupPeer(mesh, "peer-c", "Carol");

    await alice.protocol.initiateRoll([20, 4], 2);
    await flushAsync();

    await vi.advanceTimersByTimeAsync(500);
    await flushAsync();

    expect(alice.resolved).toHaveLength(1);
    expect(bob.resolved).toHaveLength(1);
    expect(carol.resolved).toHaveLength(1);

    expect(bob.resolved[0]).toEqual(alice.resolved[0]);
    expect(carol.resolved[0]).toEqual(alice.resolved[0]);
    expect(alice.resolved[0].roll[0].value).toBeGreaterThanOrEqual(1);
    expect(alice.resolved[0].roll[0].value).toBeLessThanOrEqual(20);

    alice.protocol.destroy();
    bob.protocol.destroy();
    carol.protocol.destroy();
  });

  it("never broadcasts ROLL_REVEAL before ROLL_LOCK", async () => {
    const mesh = new MockMesh();
    const alice = setupPeer(mesh, "peer-a", "Alice");
    const bob = setupPeer(mesh, "peer-b", "Bob");

    const seenBeforeLock: string[] = [];
    let lockSeen = false;
    mesh.intercept = ({ message }, deliver) => {
      if (message.type === "ROLL_LOCK") {
        lockSeen = true;
      } else if (message.type === "ROLL_REVEAL" && !lockSeen) {
        seenBeforeLock.push(message.peerId);
      }
      deliver(message);
    };

    await alice.protocol.initiateRoll([20], 0);
    await flushAsync();
    expect(seenBeforeLock).toEqual([]);

    await vi.advanceTimersByTimeAsync(500);
    await flushAsync();

    expect(seenBeforeLock).toEqual([]);
    expect(alice.resolved).toHaveLength(1);
    expect(bob.resolved).toHaveLength(1);

    alice.protocol.destroy();
    bob.protocol.destroy();
  });

  it("excludes late ROLL_COMMIT after commitWindowMs without split-brain", async () => {
    const mesh = new MockMesh();
    const alice = setupPeer(mesh, "peer-a", "Alice");
    const bob = setupPeer(mesh, "peer-b", "Bob");
    const carol = setupPeer(mesh, "peer-c", "Carol");

    mesh.intercept = ({ from, message }, deliver) => {
      if (from === "peer-c" && message.type === "ROLL_COMMIT") {
        setTimeout(() => deliver(message), 700);
        return;
      }
      deliver(message);
    };

    await alice.protocol.initiateRoll([20], 0);
    await flushAsync();

    await vi.advanceTimersByTimeAsync(500);
    await flushAsync();

    await vi.advanceTimersByTimeAsync(300);
    await flushAsync();

    expect(alice.resolved).toHaveLength(1);
    expect(bob.resolved).toHaveLength(1);
    expect(carol.resolved).toHaveLength(1);
    expect(bob.resolved[0]).toEqual(alice.resolved[0]);
    expect(carol.resolved[0]).toEqual(alice.resolved[0]);

    alice.protocol.destroy();
    bob.protocol.destroy();
    carol.protocol.destroy();
  });

  it("buffers early ROLL_REVEAL arriving before ROLL_LOCK", async () => {
    const mesh = new MockMesh();
    const alice = setupPeer(mesh, "peer-a", "Alice");
    const bob = setupPeer(mesh, "peer-b", "Bob");
    const carol = setupPeer(mesh, "peer-c", "Carol");

    mesh.intercept = ({ to, message }, deliver) => {
      if (to === "peer-c" && message.type === "ROLL_LOCK") {
        setTimeout(() => deliver(message), 50);
        return;
      }
      deliver(message);
    };

    await alice.protocol.initiateRoll([12], 1);
    await flushAsync();

    await vi.advanceTimersByTimeAsync(500);
    await flushAsync();

    await vi.advanceTimersByTimeAsync(50);
    await flushAsync();

    expect(alice.resolved).toHaveLength(1);
    expect(bob.resolved).toHaveLength(1);
    expect(carol.resolved).toHaveLength(1);
    expect(carol.resolved[0]).toEqual(alice.resolved[0]);

    alice.protocol.destroy();
    bob.protocol.destroy();
    carol.protocol.destroy();
  });

  it("rejects tampered ROLL_REVEAL and flags the offending peer", async () => {
    const mesh = new MockMesh();
    const alice = setupPeer(mesh, "peer-a", "Alice");
    const bob = setupPeer(mesh, "peer-b", "Bob");
    const carol = setupPeer(mesh, "peer-c", "Carol");

    mesh.intercept = ({ from, message }, deliver) => {
      if (from === "peer-b" && message.type === "ROLL_REVEAL") {
        deliver({
          ...message,
          secret: "f".repeat(64),
        });
        return;
      }
      deliver(message);
    };

    await alice.protocol.initiateRoll([20], 0);
    await flushAsync();

    await vi.advanceTimersByTimeAsync(500);
    await flushAsync();

    expect(alice.resolved).toHaveLength(0);
    expect(carol.resolved).toHaveLength(0);
    expect(alice.aborted).toHaveLength(1);
    expect(carol.aborted).toHaveLength(1);
    expect(alice.aborted[0].reason).toBe("tampering");
    expect(alice.aborted[0].offendingPeers).toEqual([{ peerId: "peer-b", name: "Bob" }]);
    expect(carol.aborted[0].offendingPeers).toEqual([{ peerId: "peer-b", name: "Bob" }]);

    alice.protocol.destroy();
    bob.protocol.destroy();
    carol.protocol.destroy();
  });

  it("rejects tampered ROLL_LOCK when roller alters a peer commitment", async () => {
    const mesh = new MockMesh();
    const alice = setupPeer(mesh, "peer-a", "Alice");
    const bob = setupPeer(mesh, "peer-b", "Bob");

    mesh.intercept = ({ to, message }, deliver) => {
      if (to === "peer-b" && message.type === "ROLL_LOCK") {
        deliver({
          ...message,
          participants: message.participants.map((p) =>
            p.peerId === "peer-b" ? { ...p, commitHash: "0".repeat(64) } : p,
          ),
        });
        return;
      }
      deliver(message);
    };

    await alice.protocol.initiateRoll([20], 0);
    await flushAsync();

    await vi.advanceTimersByTimeAsync(500);
    await flushAsync();

    expect(bob.aborted).toHaveLength(1);
    expect(bob.aborted[0].reason).toBe("tampering");
    expect(bob.aborted[0].offendingPeers).toEqual([{ peerId: "peer-a", name: "Alice" }]);

    alice.protocol.destroy();
    bob.protocol.destroy();
  });

  it("aborts and surfaces stalled peer when reveal times out", async () => {
    const mesh = new MockMesh();
    const alice = setupPeer(mesh, "peer-a", "Alice");
    const bob = setupPeer(mesh, "peer-b", "Bob");

    mesh.intercept = ({ from, message }, deliver) => {
      if (from === "peer-b" && message.type === "ROLL_REVEAL") {
        return;
      }
      deliver(message);
    };

    await alice.protocol.initiateRoll([20], 0);
    await flushAsync();

    await vi.advanceTimersByTimeAsync(500);
    await flushAsync();

    await vi.advanceTimersByTimeAsync(2000);
    await flushAsync();

    expect(alice.resolved).toHaveLength(0);
    expect(alice.aborted).toHaveLength(1);
    expect(alice.aborted[0].reason).toBe("timeout");
    expect(alice.aborted[0].offendingPeers).toEqual([{ peerId: "peer-b", name: "Bob" }]);
    expect(alice.aborted[0].message).toContain("Bob");

    alice.protocol.destroy();
    bob.protocol.destroy();
  });
});
