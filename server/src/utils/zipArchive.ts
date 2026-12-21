import { inflateRawSync } from 'node:zlib';

export interface ZipLimits {
  maxEntries: number;
  maxUnpackedBytes: number;
}

export const OFFICE_ZIP_LIMITS: ZipLimits = { maxEntries: 10_000, maxUnpackedBytes: 64 * 1024 * 1024 };

export class ZipLimitError extends Error {}

export class ZipFormatError extends Error {}

interface ZipEntry {
  name: string;
  method: number;
  packedSize: number;
  size: number;
  offset: number;
}

const END_SIGNATURE = 0x06054b50;
const ENTRY_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const END_RECORD_BYTES = 22;
const ENTRY_RECORD_BYTES = 46;
const LOCAL_RECORD_BYTES = 30;
const MAX_ARCHIVE_COMMENT = 0xffff;
const STORED = 0;
const DEFLATED = 8;
const BUFFER_TOO_LARGE = 'ERR_BUFFER_TOO_LARGE';

function endRecordAt(buffer: Buffer): number {
  const earliest = Math.max(0, buffer.length - END_RECORD_BYTES - MAX_ARCHIVE_COMMENT);
  for (let at = buffer.length - END_RECORD_BYTES; at >= earliest; at -= 1) {
    if (buffer.readUInt32LE(at) === END_SIGNATURE) return at;
  }
  throw new ZipFormatError('Not a zip archive');
}

export function zipEntries(buffer: Buffer, limits: ZipLimits): ZipEntry[] {
  const end = endRecordAt(buffer);
  const count = buffer.readUInt16LE(end + 10);
  if (count > limits.maxEntries) throw new ZipLimitError(`The archive holds ${count} files, more than ${limits.maxEntries}`);
  const entries: ZipEntry[] = [];
  let at = buffer.readUInt32LE(end + 16);
  for (let index = 0; index < count; index += 1) {
    if (at + ENTRY_RECORD_BYTES > buffer.length || buffer.readUInt32LE(at) !== ENTRY_SIGNATURE) throw new ZipFormatError('Broken zip directory');
    const nameLength = buffer.readUInt16LE(at + 28);
    const nameStart = at + ENTRY_RECORD_BYTES;
    entries.push({
      name: buffer.toString('utf8', nameStart, Math.min(buffer.length, nameStart + nameLength)),
      method: buffer.readUInt16LE(at + 10),
      packedSize: buffer.readUInt32LE(at + 20),
      size: buffer.readUInt32LE(at + 24),
      offset: buffer.readUInt32LE(at + 42),
    });
    at = nameStart + nameLength + buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
  }
  return entries;
}

function packedBytes(buffer: Buffer, entry: ZipEntry): Buffer {
  const at = entry.offset;
  if (at + LOCAL_RECORD_BYTES > buffer.length || buffer.readUInt32LE(at) !== LOCAL_SIGNATURE) throw new ZipFormatError(`Broken zip entry ${entry.name}`);
  const from = at + LOCAL_RECORD_BYTES + buffer.readUInt16LE(at + 26) + buffer.readUInt16LE(at + 28);
  if (from + entry.packedSize > buffer.length) throw new ZipFormatError(`Broken zip entry ${entry.name}`);
  return buffer.subarray(from, from + entry.packedSize);
}

function unpacked(entry: ZipEntry, packed: Buffer, budget: number): Buffer {
  if (entry.method === STORED) {
    if (packed.length > budget) throw new ZipLimitError('The archive unpacks past the size limit');
    return packed;
  }
  if (entry.method !== DEFLATED) throw new ZipFormatError(`Unsupported compression in ${entry.name}`);
  try {
    return inflateRawSync(packed, { maxOutputLength: Math.max(1, budget) });
  } catch (err) {
    if ((err as { code?: string }).code === BUFFER_TOO_LARGE) throw new ZipLimitError('The archive unpacks past the size limit');
    throw new ZipFormatError(`Broken zip entry ${entry.name}`);
  }
}

export function readZipTexts(buffer: Buffer, wanted: (name: string) => boolean, limits: ZipLimits = OFFICE_ZIP_LIMITS): Map<string, string> {
  const entries = zipEntries(buffer, limits).filter((entry) => wanted(entry.name));
  const declared = entries.reduce((sum, entry) => sum + entry.size, 0);
  if (declared > limits.maxUnpackedBytes) throw new ZipLimitError(`The archive declares ${declared} bytes, more than ${limits.maxUnpackedBytes}`);
  let budget = limits.maxUnpackedBytes;
  const texts = new Map<string, string>();
  for (const entry of entries) {
    const bytes = unpacked(entry, packedBytes(buffer, entry), budget);
    budget -= bytes.length;
    texts.set(entry.name, bytes.toString('utf8'));
  }
  return texts;
}
