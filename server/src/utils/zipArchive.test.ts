import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { readZipTexts, zipEntries, ZipFormatError, ZipLimitError } from './zipArchive';

async function archive(files: Record<string, string>, compression: 'DEFLATE' | 'STORE' = 'DEFLATE'): Promise<Buffer> {
  const zip = new JSZip();
  for (const [name, text] of Object.entries(files)) zip.file(name, text);
  return zip.generateAsync({ type: 'nodebuffer', compression });
}

const limits = { maxEntries: 10, maxUnpackedBytes: 1024 * 1024 };

test('the wanted files of an archive are read, packed or stored, and the rest are left alone', async () => {
  for (const compression of ['DEFLATE', 'STORE'] as const) {
    const buffer = await archive({ 'word/document.xml': '<w:t>שלום</w:t>', 'word/media/image1.png': 'x'.repeat(5000) }, compression);
    assert.deepEqual([...readZipTexts(buffer, (name) => name.endsWith('.xml'), limits)], [['word/document.xml', '<w:t>שלום</w:t>']]);
  }
});

test('a small archive that unpacks to a huge file is refused before and while it unpacks', async () => {
  const bomb = await archive({ 'word/document.xml': ' '.repeat(5 * 1024 * 1024) });
  assert.ok(bomb.length < 50_000);
  assert.throws(() => readZipTexts(bomb, () => true, limits), ZipLimitError);
  const lying = Buffer.from(bomb);
  const entry = lying.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  lying.writeUInt32LE(100, entry + 24);
  assert.equal(zipEntries(lying, limits)[0].size, 100);
  assert.throws(() => readZipTexts(lying, () => true, limits), ZipLimitError);
});

test('the size limit counts every file read, and too many files are refused', async () => {
  const half = ' '.repeat(600 * 1024);
  assert.throws(() => readZipTexts(Buffer.from(''), () => true, limits), ZipFormatError);
  const two = await archive({ 'a.xml': half, 'b.xml': half });
  assert.throws(() => readZipTexts(two, () => true, limits), ZipLimitError);
  assert.equal(readZipTexts(two, (name) => name === 'a.xml', limits).size, 1);
  const many = await archive(Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`slide${i}.xml`, 'x'])));
  assert.throws(() => readZipTexts(many, () => true, limits), ZipLimitError);
});

test('a file that is not an archive is unreadable, not a crash', () => {
  assert.throws(() => readZipTexts(Buffer.from('%PDF-1.7 not a zip at all'), () => true, limits), ZipFormatError);
});
