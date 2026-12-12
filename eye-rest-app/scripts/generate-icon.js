const fs = require('node:fs');
const path = require('node:path');
const { STATUS_COLORS, createEyePngBuffer } = require('../src/main/iconPng');

function buildIcoFromPngs(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0; // palette count
    dir[3] = 0; // reserved
    dir.writeUInt16LE(1, 4); // color planes
    dir.writeUInt16LE(32, 6); // bits per pixel
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

const assetsDir = path.join(__dirname, '..', 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

const sizes = [16, 24, 32, 48, 64, 128, 256];
const entries = sizes.map((size) => ({
  size,
  png: createEyePngBuffer(size, STATUS_COLORS.running)
}));

fs.writeFileSync(path.join(assetsDir, 'icon.png'), entries[entries.length - 1].png);
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), buildIcoFromPngs(entries));
console.log('Generated assets/icon.png and assets/icon.ico');
