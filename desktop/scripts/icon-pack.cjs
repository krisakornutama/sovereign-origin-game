// desktop/scripts/icon-pack.cjs — pure ICO container packer (no dependencies, Node-safe).
//
// Windows .ico files may embed PNG images directly (Vista+). We pack the PNG renders produced
// from assets/icon.svg at build time; nothing raster is ever committed to the repo.
'use strict';

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function isValidPng(buf) {
  return Buffer.isBuffer(buf) && buf.length > 24 && buf.subarray(0, 8).equals(PNG_SIG);
}

/** Read width/height from a PNG IHDR chunk (offsets 16/20). */
function pngSize(buf) {
  if (!isValidPng(buf)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/**
 * Pack [{ size, png }] into one .ico buffer (PNG-compressed entries, 32-bit RGBA).
 * Entries are sorted largest-first; size 256 is stored as 0 in the directory, per the format.
 */
function packIco(entries) {
  if (!Array.isArray(entries) || entries.length === 0) throw new Error('packIco: entries required');
  if (entries.length > 255) throw new Error('packIco: too many entries');
  const items = entries
    .map((entry) => {
      if (!entry || !isValidPng(entry.png)) throw new Error('packIco: entry png must be a PNG buffer');
      const dims = pngSize(entry.png);
      if (dims.width !== dims.height) throw new Error('packIco: icons must be square');
      const size = entry.size === undefined ? dims.width : entry.size;
      if (!Number.isInteger(size) || size < 1 || size > 256) throw new Error('packIco: size must be 1..256');
      if (size !== dims.width) throw new Error('packIco: entry size does not match PNG dimensions');
      return { size, png: entry.png };
    })
    .sort((a, b) => b.size - a.size);

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(items.length, 4);

  const dir = Buffer.alloc(16 * items.length);
  let offset = 6 + dir.length;
  items.forEach((item, i) => {
    const o = i * 16;
    dir.writeUInt8(item.size >= 256 ? 0 : item.size, o); // width (0 = 256)
    dir.writeUInt8(item.size >= 256 ? 0 : item.size, o + 1); // height (0 = 256)
    dir.writeUInt8(0, o + 2); // color palette size
    dir.writeUInt8(0, o + 3); // reserved
    dir.writeUInt16LE(1, o + 4); // color planes
    dir.writeUInt16LE(32, o + 6); // bits per pixel
    dir.writeUInt32LE(item.png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += item.png.length;
  });

  return Buffer.concat([header, dir, ...items.map((it) => it.png)]);
}

module.exports = { PNG_SIG, isValidPng, pngSize, packIco };
