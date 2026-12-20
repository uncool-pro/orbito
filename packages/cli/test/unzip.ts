// Reads a zip back the way an unzip program does: from the central directory at the end, each entry checked against its
// local header, inflated and its CRC-32 compared. For the tests of the zip writer and of the prototype export.
import { crc32, inflateRawSync } from 'node:zlib';

export type ZipRead = { name: string; method: number; crc: number; data: Buffer };

export const unzip = (zip: Buffer): ZipRead[] => {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));

  if (end < 0) throw new Error('no end of central directory');
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const out: ZipRead[] = [];

  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error(`entry ${i}: not a central directory header`);
    const method = zip.readUInt16LE(at + 10);
    const crc = zip.readUInt32LE(at + 16);
    const size = zip.readUInt32LE(at + 20);
    const length = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const extra = zip.readUInt16LE(at + 30);
    const comment = zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);

    if (zip.readUInt32LE(local) !== 0x04034b50) throw new Error(`${name}: no local header`);
    if (zip.readUInt32LE(local + 14) !== crc) throw new Error(`${name}: the local header has another CRC`);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const body = zip.subarray(start, start + size);
    const data = method === 8 ? inflateRawSync(body) : Buffer.from(body);

    if (data.length !== length) throw new Error(`${name}: ${data.length} bytes, the header says ${length}`);
    if (crc32(data) !== crc) throw new Error(`${name}: the CRC does not match`);
    out.push({ name, method, crc, data });
    at += 46 + nameLength + extra + comment;
  }

  return out;
};
