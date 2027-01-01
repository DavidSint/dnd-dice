export const SECRET_BYTE_LENGTH = 32;
export const HEX_64_REGEX = /^[0-9a-f]{64}$/;

const UINT32_RANGE = 0x1_0000_0000;
const textEncoder = new TextEncoder();

export function isValidHex64(value: string): boolean {
  return HEX_64_REGEX.test(value);
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error("Invalid hex string");
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function generateSecret(): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(SECRET_BYTE_LENGTH));
}

export function generateSecretHex(): string {
  return bytesToHex(generateSecret());
}

export async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", copy);
  return new Uint8Array(digest);
}

export async function computeCommitHash(secretHex: string): Promise<string> {
  if (!isValidHex64(secretHex)) {
    throw new Error("Secret must be a 64-character lowercase hex string");
  }
  const secretBytes = hexToBytes(secretHex);
  const digest = await sha256(secretBytes);
  return bytesToHex(digest);
}

export async function verifyCommitment(secretHex: string, expectedCommitHash: string): Promise<boolean> {
  if (!isValidHex64(secretHex) || !isValidHex64(expectedCommitHash)) {
    return false;
  }
  const actualCommitHash = await computeCommitHash(secretHex);
  return actualCommitHash === expectedCommitHash;
}

export function sortParticipantsByPeerId<T extends { peerId: string }>(participants: readonly T[]): T[] {
  return [...participants].sort((a, b) => {
    if (a.peerId < b.peerId) return -1;
    if (a.peerId > b.peerId) return 1;
    return 0;
  });
}

export async function computeFinalHash(
  rollId: string,
  reveals: ReadonlyArray<{ peerId: string; secret: string }>,
): Promise<Uint8Array> {
  const sorted = sortParticipantsByPeerId(reveals);
  const rollIdBytes = textEncoder.encode(rollId);
  const combined = new Uint8Array(rollIdBytes.length + sorted.length * SECRET_BYTE_LENGTH);
  combined.set(rollIdBytes, 0);

  let offset = rollIdBytes.length;
  for (const entry of sorted) {
    if (!isValidHex64(entry.secret)) {
      throw new Error(`Invalid secret for peer ${entry.peerId}`);
    }
    const secretBytes = hexToBytes(entry.secret);
    combined.set(secretBytes, offset);
    offset += SECRET_BYTE_LENGTH;
  }

  return sha256(combined);
}

export async function rejectionSampleDie(sides: number, nextUint32: () => Promise<number>): Promise<number> {
  if (!Number.isInteger(sides) || sides < 2 || sides > 0xffff_ffff) {
    throw new Error(`Invalid die sides: ${sides}`);
  }
  const limit = UINT32_RANGE - (UINT32_RANGE % sides);
  while (true) {
    const value = await nextUint32();
    if (value < limit) {
      return (value % sides) + 1;
    }
  }
}

export async function deriveDiceRolls(finalHash: Uint8Array, dice: readonly number[]): Promise<number[]> {
  if (finalHash.length !== SECRET_BYTE_LENGTH) {
    throw new Error("finalHash must be 32 bytes");
  }

  let currentBlock = finalHash;
  let wordIndex = 0;
  let blockCounter = 0;

  const nextUint32 = async (): Promise<number> => {
    if (wordIndex >= 8) {
      blockCounter += 1;
      const input = new Uint8Array(finalHash.length + 4);
      input.set(finalHash, 0);
      const counterView = new DataView(input.buffer, finalHash.length, 4);
      counterView.setUint32(0, blockCounter, false);
      currentBlock = await sha256(input);
      wordIndex = 0;
    }
    const view = new DataView(currentBlock.buffer, currentBlock.byteOffset, currentBlock.byteLength);
    const word = view.getUint32(wordIndex * 4, false);
    wordIndex += 1;
    return word;
  };

  const results: number[] = [];
  for (const sides of dice) {
    results.push(await rejectionSampleDie(sides, nextUint32));
  }
  return results;
}
