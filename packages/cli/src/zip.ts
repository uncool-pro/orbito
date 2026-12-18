/**
 * A zip archive written with Node alone (`zlib`: deflate and CRC-32), so exporting a prototype adds no package to trust.
 * Only what the export needs: files (no folders as entries, no links, no encryption, no zip64), names in UTF-8, each file
 * deflated unless that makes it bigger. Every system's own unzip reads it (Explorer, Finder, `unzip`, `tar -xf`).
 */
import { crc32, deflateRawSync } from 'node:zlib';

export type ZipEntry = { name: string; data: Buffer | string };

/** zip has no zip64 here: past these limits the archive would be silently wrong, so it is refused instead. */
const MAX_FILES = 0xffff;
const MAX_BYTES = 0xffffffff;

/** The date and time a zip stores (MS-DOS form: two-second steps, local time, nothing before 1980). */
const dosTime = (when: Date): { time: number; date: number } => {
  const year = Math.max(1980, when.getFullYear());

  return {
    time: (when.getHours() << 11) | (when.getMinutes() << 5) | Math.floor(when.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(),
  };
};

/** A name inside the archive: forward slashes, never absolute, never `..`, never empty. */
const entryName = (name: string): string => {
  const clean = name.replace(/\\/g, '/');

  if (!clean || clean.startsWith('/') || /^[a-z]:/i.test(clean) || clean.split('/').some((p) => p === '..' || p === ''))
    throw new Error(`not a file name for a zip: ${name}`);

  return clean;
};

/** The archive with these files, in this order. */
export const zipFiles = (entries: ZipEntry[], when = new Date()): Buffer => {
  if (entries.length > MAX_FILES) throw new Error(`too many files for a zip: ${entries.length}`);
  const { time, date } = dosTime(when);
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  const seen = new Set<string>();
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entryName(entry.name), 'utf8');
    const data = typeof entry.data === 'string' ? Buffer.from(entry.data, 'utf8') : entry.data;

    if (seen.has(name.toString())) throw new Error(`the same file twice in a zip: ${entry.name}`);
    seen.add(name.toString());
    if (data.length > MAX_BYTES) throw new Error(`a file too large for a zip: ${entry.name}`);
    const deflated = deflateRawSync(data, { level: 9 });
    // stored when deflating does not help (images, fonts): smaller, and nothing to inflate
    const stored = deflated.length >= data.length;
    const body = stored ? data : deflated;
    const crc = crc32(data);
    const method = stored ? 0 : 8;
    // bit 11: the name is UTF-8
    const flags = 0x0800;
    const local = Buffer.alloc(30);

    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    const head = Buffer.alloc(46);

    head.writeUInt32LE(0x02014b50, 0);
    // made by: version 2.0 on Unix (3), so the permissions below are read
    head.writeUInt16LE((3 << 8) | 20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(flags, 8);
    head.writeUInt16LE(method, 10);
    head.writeUInt16LE(time, 12);
    head.writeUInt16LE(date, 14);
    head.writeUInt32LE(crc, 16);
    head.writeUInt32LE(body.length, 20);
    head.writeUInt32LE(data.length, 24);
    head.writeUInt16LE(name.length, 28);
    // extra, comment, disk, internal attributes: none
    head.writeUInt16LE(0, 30);
    head.writeUInt16LE(0, 32);
    head.writeUInt16LE(0, 34);
    head.writeUInt16LE(0, 36);
    // a plain file, rw-r--r--
    head.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    head.writeUInt32LE(offset, 42);
    locals.push(local, name, body);
    central.push(head, name);
    offset += local.length + name.length + body.length;
    if (offset > MAX_BYTES) throw new Error('the prototype is too large for a zip');
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);

  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, directory, end]);
};
