// Erzeugt app/icons/*.png (Topf-Glyph auf blauem Verlauf). Nur Node-Builtins: node scripts/make-icons.js
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (type, data) => {
  const t = Buffer.from(type), len = Buffer.alloc(4), c = Buffer.alloc(4);
  len.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, c]);
};
function png(size, rgb) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; rgb.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// Rechtecke (x0,y0,x1,y1,Radius) in Einheitskoordinaten; Mittelpunkt (.5,.5).
const SHAPES = [
  [.27, .44, .73, .70, .06], // Topf
  [.24, .37, .76, .42, .025], // Deckel
  [.18, .49, .27, .53, .02], [.73, .49, .82, .53, .02], // Griffe
  [.465, .285, .535, .355, .035], // Knauf
];
const inRR = (x, y, [x0, y0, x1, y1, r]) => {
  const dx = Math.max(x0 + r - x, 0, x - (x1 - r)), dy = Math.max(y0 + r - y, 0, y - (y1 - r));
  return x >= x0 && x <= x1 && y >= y0 && y <= y1 && dx * dx + dy * dy <= r * r;
};
const mix = (a, b, t) => Math.round(a + (b - a) * t);

function render(size, glyph) {
  const rgb = Buffer.alloc(size * size * 3), N = 3;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let cov = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = (px + (i + .5) / N) / size, y = (py + (j + .5) / N) / size;
      const u = (x - .5) / glyph + .5, v = (y - .5) / glyph + .5;
      if (SHAPES.some((s) => inRR(u, v, s))) cov++;
    }
    const a = cov / (N * N), t = py / size; // #4DA3FF -> #007AFF
    const o = (py * size + px) * 3;
    rgb[o] = mix(mix(0x4d, 0x00, t), 255, a); rgb[o + 1] = mix(mix(0xa3, 0x7a, t), 255, a); rgb[o + 2] = 255;
  }
  return png(size, rgb);
}

mkdirSync("app/icons", { recursive: true });
writeFileSync("app/icons/icon-180.png", render(180, 1.1));
writeFileSync("app/icons/icon-192.png", render(192, 1.1));
writeFileSync("app/icons/icon-512.png", render(512, 1.1));
writeFileSync("app/icons/icon-512-maskable.png", render(512, .9)); // Glyph im 80%-Sicherheitskreis
