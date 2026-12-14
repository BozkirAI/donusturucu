/**
 * Pure TypeScript 24-bit uncompressed Windows BMP (DIB BITMAPINFOHEADER) encoder.
 * Works in all browsers and Node without relying on canvas.toBlob('image/bmp').
 */
export function encodeBmp24(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Uint8Array {
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const out = new Uint8Array(fileSize);
  const view = new DataView(out.buffer);

  // BITMAPFILEHEADER (14 bytes)
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true); // pixel data offset

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true); // header size
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // positive = bottom-up
  view.setUint16(26, 1, true); // color planes
  view.setUint16(28, 24, true); // bits per pixel
  view.setUint32(30, 0, true); // BI_RGB (no compression)
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true); // 72 DPI X
  view.setInt32(42, 2835, true); // 72 DPI Y
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  let dstRow = 54;
  for (let y = height - 1; y >= 0; y--) {
    let dst = dstRow;
    const srcRow = y * width * 4;
    for (let x = 0; x < width; x++) {
      const idx = srcRow + x * 4;
      out[dst++] = rgba[idx + 2]; // B
      out[dst++] = rgba[idx + 1]; // G
      out[dst++] = rgba[idx + 0]; // R
    }
    dstRow += rowSize;
  }

  return out;
}
