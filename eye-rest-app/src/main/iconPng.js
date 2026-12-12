const zlib = require('node:zlib');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgbaBuffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgbaBuffer.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function blendPixel(buf, width, x, y, r, g, b, alpha) {
  if (alpha <= 0) return;
  const idx = (y * width + x) * 4;
  const a = Math.min(1, Math.max(0, alpha));
  const inv = 1 - a;
  const existingA = buf[idx + 3] / 255;
  const outA = a + existingA * inv;
  if (outA <= 0) return;

  buf[idx] = Math.round((r * a + buf[idx] * existingA * inv) / outA);
  buf[idx + 1] = Math.round((g * a + buf[idx + 1] * existingA * inv) / outA);
  buf[idx + 2] = Math.round((b * a + buf[idx + 2] * existingA * inv) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function createEyePngBuffer(size, accentRgb) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const outerR = size * 0.45;
  const irisR = size * 0.16;
  const pupilR = size * 0.08;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      const badgeAlpha = Math.max(0, Math.min(1, outerR + 0.7 - dist));
      if (badgeAlpha > 0) {
        blendPixel(buf, size, x, y, 18, 28, 36, badgeAlpha);
        const ringDist = Math.abs(dist - (outerR - size * 0.04));
        const ringAlpha = Math.max(0, Math.min(1, size * 0.045 - ringDist));
        if (ringAlpha > 0) {
          blendPixel(buf, size, x, y, accentRgb[0], accentRgb[1], accentRgb[2], ringAlpha * badgeAlpha);
        }
      }

      const nx = dx / (size * 0.34);
      const ny = dy / (size * 0.2);
      const eyeEq = nx * nx + ny * ny;
      if (Math.abs(nx) <= 1.02) {
        const edge = Math.sqrt(Math.max(0, eyeEq));
        const eyeFillAlpha = Math.max(0, Math.min(1, (1.0 - edge) * (size * 0.12)));
        if (eyeFillAlpha > 0) {
          blendPixel(buf, size, x, y, 236, 246, 248, eyeFillAlpha);
        }
      }

      const irisAlpha = Math.max(0, Math.min(1, irisR + 0.6 - dist));
      if (irisAlpha > 0) {
        blendPixel(buf, size, x, y, accentRgb[0], accentRgb[1], accentRgb[2], irisAlpha);
      }

      const pupilAlpha = Math.max(0, Math.min(1, pupilR + 0.5 - dist));
      if (pupilAlpha > 0) {
        blendPixel(buf, size, x, y, 14, 22, 28, pupilAlpha);
      }
    }
  }

  return encodePngRgba(size, size, buf);
}

const STATUS_COLORS = {
  running: [45, 212, 191],
  paused: [245, 158, 11],
  idle_paused: [245, 158, 11],
  on_break: [56, 189, 248]
};

module.exports = {
  STATUS_COLORS,
  createEyePngBuffer
};
