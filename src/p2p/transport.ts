import { joinRoom } from "trystero";
import { isProtocolMessage, type PeerTransport, type ProtocolMessage } from "./types";

const APP_ID = "dnd-dice-p2p-v1";
const ACTION_NAME = "dice";

export async function createTrysteroTransport(gameId: string): Promise<PeerTransport> {
  const room = joinRoom({ appId: APP_ID }, gameId);
  const selfInfo = await room.getSelf();
  const selfId = selfInfo.peerId;

  const action = room.makeAction<string>(ACTION_NAME);
  const connectedPeers = new Set<string>(Object.keys(room.getPeers()));
  const messageHandlers = new Set<(message: ProtocolMessage, senderPeerId: string) => void>();
  const joinHandlers = new Set<(peerId: string) => void>();
  const leaveHandlers = new Set<(peerId: string) => void>();

  const unsubMessage = action.onMessage((payload, context) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(payload);
    } catch {
      return;
    }
    if (!isProtocolMessage(parsed)) {
      return;
    }
    for (const handler of messageHandlers) {
      handler(parsed, context.peerId);
    }
  });

  const unsubJoin = room.onPeerJoin(({ peerId }) => {
    connectedPeers.add(peerId);
    for (const handler of joinHandlers) {
      handler(peerId);
    }
  });

  const unsubLeave = room.onPeerLeave(({ peerId }) => {
    connectedPeers.delete(peerId);
    for (const handler of leaveHandlers) {
      handler(peerId);
    }
  });

  return {
    selfId,
    getConnectedPeerIds(): string[] {
      return Array.from(connectedPeers);
    },
    broadcast(message: ProtocolMessage): void {
      if (connectedPeers.size === 0) {
        return;
      }
      void action.send(JSON.stringify(message)).catch((err: unknown) => {
        console.error("Failed to broadcast P2P message", err);
      });
    },
    onMessage(handler: (message: ProtocolMessage, senderPeerId: string) => void): () => void {
      messageHandlers.add(handler);
      return () => {
        messageHandlers.delete(handler);
      };
    },
    onPeerJoin(handler: (peerId: string) => void): () => void {
      joinHandlers.add(handler);
      return () => {
        joinHandlers.delete(handler);
      };
    },
    onPeerLeave(handler: (peerId: string) => void): () => void {
      leaveHandlers.add(handler);
      return () => {
        leaveHandlers.delete(handler);
      };
    },
    destroy(): void {
      unsubMessage();
      unsubJoin();
      unsubLeave();
      messageHandlers.clear();
      joinHandlers.clear();
      leaveHandlers.clear();
      connectedPeers.clear();
      void room.leave();
    },
  };
}
