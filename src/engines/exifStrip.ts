/**
 * Binary JPEG EXIF / XMP / IPTC / COM segment stripper.
 * Removes APP1 (0xE1), APP2 (0xE2), APP13 (0xED), and COM (0xFE) segments
 * without re-compressing the entropy-coded image stream.
 */
const STRIP_MARKERS = new Set([0xe1, 0xe2, 0xed, 0xfe]);

export function hasJpegMetadata(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return false;
  }
  let pos = 2;
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) break;
    const marker = bytes[pos + 1];
    if (marker === 0xda || marker === 0xd9) break; // SOS / EOI
    const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (segLen < 2) break;
    if (STRIP_MARKERS.has(marker)) return true;
    pos += 2 + segLen;
  }
  return false;
}

export function stripJpegExif(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }

  const chunks: Uint8Array[] = [bytes.subarray(0, 2)];
  let pos = 2;

  while (pos + 2 <= bytes.length) {
    if (bytes[pos] !== 0xff) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    const marker = bytes[pos + 1];
    // Start of Scan or End of Image -> keep everything remaining untouched
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    // Standalone markers without length
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(bytes.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }

    if (pos + 4 > bytes.length) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
    const segEnd = Math.min(bytes.length, pos + 2 + segLen);

    if (!STRIP_MARKERS.has(marker)) {
      chunks.push(bytes.subarray(pos, segEnd));
    }

    pos = segEnd;
  }

  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.length;
  }
  return out;
}
