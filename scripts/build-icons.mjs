/**
 * Renders the PolyProf toolbar icons into public/icons from the supplied
 * PolyStar Guide artwork at public/icons/polystarguide.svg.
 *
 * Kept as a script rather than committed-only binaries so the mark can be
 * regenerated if the palette changes. Run: npm run build:icons
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const outputDir = resolve(dirname(fileURLToPath(import.meta.url)), "../public/icons");
const sizes = [16, 32, 48, 128];

const background = [21, 71, 52]; // #154734
const ring = [197, 183, 131]; // #C5B783
const star = [228, 197, 128]; // #E4C580
const highlight = [250, 237, 197]; // #FAEDC5
const samples = 4;

const starPoints = [[50, 12], [58, 41], [87, 50], [58, 59], [50, 88], [42, 59], [13, 50], [42, 41]];
const highlightPoints = [[50, 12], [50, 50], [87, 50], [58, 41]];

function isInsidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Signed-distance style corner test, so the tile reads as a rounded square. */
function isInsideRoundedRect(x, y, size, radius) {
  const dx = Math.max(radius - x, 0, x - (size - radius));
  const dy = Math.max(radius - y, 0, y - (size - radius));
  return Math.hypot(dx, dy) <= radius;
}

function mix(base, overlay, opacity) {
  return base.map((channel, index) => Math.round(channel * (1 - opacity) + overlay[index] * opacity));
}

function scalePoints(size, points) {
  return points.map(([x, y]) => [x * size / 100, y * size / 100]);
}

function renderRgba(size) {
  const polygon = scalePoints(size, starPoints);
  const gloss = scalePoints(size, highlightPoints);
  const radius = size * 0.22;
  const pixels = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let tileHits = 0;
      const colorTotal = [0, 0, 0];

      // Supersample, since these render as small as 16px and hard edges alias badly.
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) / samples;
          const py = y + (sy + 0.5) / samples;
          if (!isInsideRoundedRect(px, py, size, radius)) continue;
          tileHits += 1;

          let color = background;
          const scaledX = px * 100 / size;
          const scaledY = py * 100 / size;
          const distance = Math.hypot(scaledX - 50, scaledY - 50);
          if (Math.abs(distance - 32) <= 0.6) color = mix(color, ring, 0.65);
          if (isInsidePolygon(px, py, polygon)) color = star;
          if (isInsidePolygon(px, py, gloss)) color = highlight;
          if (distance <= 4) color = background;
          for (let channel = 0; channel < 3; channel += 1) colorTotal[channel] += color[channel];
        }
      }

      const total = samples * samples;
      const offset = (y * size + x) * 4;

      for (let channel = 0; channel < 3; channel += 1) {
        pixels[offset + channel] = tileHits === 0 ? 0 : Math.round(colorTotal[channel] / tileHits);
      }
      pixels[offset + 3] = Math.round(255 * tileHits / total);
    }
  }
  return pixels;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typed = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typed) >>> 0);
  return Buffer.concat([length, typed, crc]);
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return c ^ 0xffffffff;
}

function encodePng(size, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // truecolour with alpha
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0; // no per-scanline filter
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync(outputDir, { recursive: true });
for (const size of sizes) {
  const file = resolve(outputDir, `icon-${size}.png`);
  writeFileSync(file, encodePng(size, renderRgba(size)));
  console.log(`wrote ${file}`);
}
