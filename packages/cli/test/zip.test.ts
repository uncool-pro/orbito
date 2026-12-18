import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { zipFiles } from '../src/zip.ts';
import { unzip } from './unzip.ts';

const files = [
  { name: 'index.html', data: '<!doctype html><title>x</title>'.repeat(40) },
  { name: 'assets/app.js', data: 'console.log(1);\n'.repeat(200) },
  { name: 'photos/żółw.txt', data: 'zażółć gęślą jaźń' },
  // random bytes do not deflate: stored as they are
  { name: 'fonts/noise.bin', data: randomBytes(512) },
  { name: 'empty.txt', data: '' },
];

describe('the zip writer', () => {
  const zip = zipFiles(files, new Date(2026, 11, 18, 14, 30, 22));
  const read = unzip(zip);

  it('writes every file under its name, in order, with its CRC-32', () => {
    expect(read.map((e) => e.name)).toEqual(files.map((f) => f.name));
    read.forEach((e, i) => {
      const data = files[i]!.data;
      const bytes = typeof data === 'string' ? Buffer.from(data) : data;

      expect(e.data.equals(bytes)).toBe(true);
      expect(e.crc).toBe(crc32(bytes));
    });
  });

  it('deflates what gets smaller and stores what does not', () => {
    expect(read.find((e) => e.name === 'assets/app.js')!.method).toBe(8);
    expect(read.find((e) => e.name === 'fonts/noise.bin')!.method).toBe(0);
    expect(zip.length).toBeLessThan(files.reduce((n, f) => n + Buffer.byteLength(f.data), 0));
  });

  it('keeps the date and time, and says the names are UTF-8', () => {
    const at = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    const first = zip.readUInt32LE(at + 16);

    expect(zip.readUInt16LE(first + 8) & 0x0800).toBe(0x0800);
    // 14:30:22 → 14 << 11 | 30 << 5 | 11; 2026-12-18 → 46 << 9 | 12 << 5 | 18
    expect(zip.readUInt16LE(first + 12)).toBe((14 << 11) | (30 << 5) | 11);
    expect(zip.readUInt16LE(first + 14)).toBe((46 << 9) | (12 << 5) | 18);
  });

  it('refuses names that would land outside the folder it is unpacked into, and a file twice', () => {
    for (const name of ['../evil.txt', '/abs.txt', 'C:/abs.txt', 'a/../../b', 'a//b', ''])
      expect(() => zipFiles([{ name, data: 'x' }])).toThrow(/not a file name/);
    expect(zipFiles([{ name: 'a\\b.txt', data: 'x' }]).includes(Buffer.from('a/b.txt'))).toBe(true);
    expect(() =>
      zipFiles([
        { name: 'a', data: '1' },
        { name: 'a', data: '2' },
      ]),
    ).toThrow(/twice/);
  });

  it('is what deflate makes: the system inflates it the same way', () => {
    const big = Buffer.from('abc'.repeat(1000));

    expect(unzip(zipFiles([{ name: 'big.txt', data: big }]))[0]!.data.length).toBe(big.length);
    expect(deflateRawSync(big).length).toBeLessThan(big.length);
  });

  // the archive opens in the system's own tool too (bsdtar on Windows and macOS, unzip on Linux), when there is one
  const tool = ((): [string, string[]] | undefined => {
    if (process.platform === 'win32')
      return existsSync('C:\\Windows\\System32\\tar.exe') ? ['C:\\Windows\\System32\\tar.exe', ['-xf']] : undefined;
    try {
      execFileSync('unzip', ['-v'], { stdio: 'ignore' });

      return ['unzip', ['-q']];
    } catch {
      return undefined;
    }
  })();

  it.skipIf(!tool)("opens in the system's own unzip", () => {
    const dir = mkdtempSync(join(tmpdir(), 'orbito-zip-'));

    try {
      writeFileSync(join(dir, 'a.zip'), zip);
      execFileSync(tool![0], [...tool![1], 'a.zip'], { cwd: dir, stdio: 'ignore' });
      expect(readFileSync(join(dir, 'assets/app.js'), 'utf8')).toBe(files[1]!.data);
      expect(readFileSync(join(dir, 'photos/żółw.txt'), 'utf8')).toBe('zażółć gęślą jaźń');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
