'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const { PNG_SIG, isValidPng, pngSize, packIco } = require('../scripts/icon-pack.cjs');

/** Minimal PNG header (signature + IHDR width/height) — enough for icon-pack's size checks. */
function fakePng(width, height = width) {
  const buf = Buffer.alloc(33);
  PNG_SIG.copy(buf, 0);
  buf.writeUInt32BE(13, 8); // IHDR length
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

test('icon-pack: validates PNG buffers and reads square dimensions', () => {
  const png = fakePng(64);
  assert.equal(isValidPng(png), true);
  assert.deepEqual(pngSize(png), { width: 64, height: 64 });
  assert.equal(isValidPng(Buffer.from('not a png')), false);
  assert.equal(isValidPng(null), false);
  assert.equal(pngSize(Buffer.alloc(4)), null);
});

test('icon-pack: packIco writes a valid ICONDIR + entries sorted largest-first with PNG payloads', () => {
  const sizes = [16, 256, 32, 128];
  const entries = sizes.map((size) => ({ size, png: fakePng(size) }));
  const ico = packIco(entries);
  assert.equal(ico.readUInt16LE(0), 0, 'reserved');
  assert.equal(ico.readUInt16LE(2), 1, 'type = icon');
  assert.equal(ico.readUInt16LE(4), sizes.length, 'image count');
  let offset = 6 + 16 * entries.length;
  [256, 128, 32, 16].forEach((size, i) => {
    const o = 6 + i * 16;
    assert.equal(ico.readUInt8(o), size >= 256 ? 0 : size, `entry ${i} width byte`);
    assert.equal(ico.readUInt8(o + 1), size >= 256 ? 0 : size, `entry ${i} height byte`);
    assert.equal(ico.readUInt16LE(o + 4), 1, 'planes');
    assert.equal(ico.readUInt16LE(o + 6), 32, 'bpp');
    const len = ico.readUInt32LE(o + 8);
    const off = ico.readUInt32LE(o + 12);
    assert.equal(off, offset, `entry ${i} offset`);
    assert.equal(len, fakePng(size).length, `entry ${i} length`);
    assert.ok(ico.subarray(off, off + 8).equals(PNG_SIG), `entry ${i} PNG signature`);
    assert.equal(ico.readUInt32BE(off + 16), size, `entry ${i} embedded width`);
    offset += len;
  });
  assert.equal(offset, ico.length, 'payloads fill the file exactly');
});

test('icon-pack: packIco rejects bad input (no entries, non-PNG, non-square, mismatched/oversized size)', () => {
  assert.throws(() => packIco([]), /entries required/);
  assert.throws(() => packIco(null), /entries required/);
  assert.throws(() => packIco([{ size: 16, png: Buffer.from('x') }]), /PNG/);
  assert.throws(() => packIco([{ size: 32, png: fakePng(32, 16) }]), /square/);
  assert.throws(() => packIco([{ size: 48, png: fakePng(32) }]), /does not match/);
  assert.throws(() => packIco([{ size: 512, png: fakePng(512) }]), /1\.\.256/);
  assert.throws(() => packIco([{ png: fakePng(300) }]), /1\.\.256/);
});
