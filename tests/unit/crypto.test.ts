import { describe, expect, it } from "vitest";
import {
  bytesToHex,
  computeCommitHash,
  computeFinalHash,
  deriveDiceRolls,
  generateSecret,
  generateSecretHex,
  hexToBytes,
  rejectionSampleDie,
  SECRET_BYTE_LENGTH,
  sortParticipantsByPeerId,
  verifyCommitment,
} from "../../src/p2p/crypto";

describe("P2P Web Crypto primitives", () => {
  it("generates 32-byte secrets", () => {
    const a = generateSecret();
    const b = generateSecret();
    expect(a).toBeInstanceOf(Uint8Array);
    expect(a.byteLength).toBe(SECRET_BYTE_LENGTH);
    expect(b.byteLength).toBe(SECRET_BYTE_LENGTH);
    expect(bytesToHex(a)).not.toBe(bytesToHex(b));
  });

  it("computes and verifies SHA-256 commitments", async () => {
    const secretHex = generateSecretHex();
    const commitHash = await computeCommitHash(secretHex);
    expect(commitHash).toMatch(/^[0-9a-f]{64}$/);

    await expect(verifyCommitment(secretHex, commitHash)).resolves.toBe(true);

    const wrongSecret = generateSecretHex();
    await expect(verifyCommitment(wrongSecret, commitHash)).resolves.toBe(false);
    await expect(verifyCommitment("not-hex", commitHash)).resolves.toBe(false);
    await expect(verifyCommitment(secretHex, "not-hex")).resolves.toBe(false);
  });

  it("computes deterministic finalHash regardless of participant order", async () => {
    const s1 = generateSecretHex();
    const s2 = generateSecretHex();
    const s3 = generateSecretHex();
    const rollId = "roll-123";

    const hashA = await computeFinalHash(rollId, [
      { peerId: "peer-c", secret: s3 },
      { peerId: "peer-a", secret: s1 },
      { peerId: "peer-b", secret: s2 },
    ]);

    const hashB = await computeFinalHash(rollId, [
      { peerId: "peer-b", secret: s2 },
      { peerId: "peer-c", secret: s3 },
      { peerId: "peer-a", secret: s1 },
    ]);

    expect(bytesToHex(hashA)).toBe(bytesToHex(hashB));

    const hashDifferentRoll = await computeFinalHash("roll-456", [
      { peerId: "peer-a", secret: s1 },
      { peerId: "peer-b", secret: s2 },
      { peerId: "peer-c", secret: s3 },
    ]);

    expect(bytesToHex(hashA)).not.toBe(bytesToHex(hashDifferentRoll));
  });

  it("sorts participants deterministically by code unit", () => {
    const sorted = sortParticipantsByPeerId([{ peerId: "peer-b" }, { peerId: "Peer-A" }, { peerId: "peer-a" }]);
    expect(sorted.map((p) => p.peerId)).toEqual(["Peer-A", "peer-a", "peer-b"]);
  });

  it("rejects biased values >= limit in rejectionSampleDie", async () => {
    const UINT32_RANGE = 0x1_0000_0000;
    const sides = 6;
    const limit = UINT32_RANGE - (UINT32_RANGE % sides);

    const sequence = [limit, limit + 1, 0xffff_ffff, limit - 1];
    let index = 0;
    const result = await rejectionSampleDie(sides, async () => {
      const value = sequence[index];
      index += 1;
      return value;
    });

    expect(index).toBe(4);
    expect(result).toBe(((limit - 1) % sides) + 1);
  });

  it("maps boundary values uniformly for d20 and d100", async () => {
    for (const sides of [6, 20, 100]) {
      const UINT32_RANGE = 0x1_0000_0000;
      const limit = UINT32_RANGE - (UINT32_RANGE % sides);

      const minRoll = await rejectionSampleDie(sides, async () => 0);
      const maxRoll = await rejectionSampleDie(sides, async () => limit - 1);
      expect(minRoll).toBe(1);
      expect(maxRoll).toBe(sides);
    }
  });

  it("derives deterministic dice rolls for single, multi, and >8 dice", async () => {
    const finalHash = hexToBytes("a".repeat(64));
    const dice = [4, 6, 8, 10, 12, 20, 100, 6, 20, 12, 4, 8];

    const rolls1 = await deriveDiceRolls(finalHash, dice);
    const rolls2 = await deriveDiceRolls(finalHash, dice);

    expect(rolls1).toEqual(rolls2);
    expect(rolls1).toHaveLength(dice.length);
    for (let i = 0; i < dice.length; i += 1) {
      expect(rolls1[i]).toBeGreaterThanOrEqual(1);
      expect(rolls1[i]).toBeLessThanOrEqual(dice[i]);
    }
  });
});
