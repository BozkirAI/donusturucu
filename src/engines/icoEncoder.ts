export interface IcoFrameInput {
  width: number;
  height: number;
  pngBytes: Uint8Array;
}

/**
 * Encodes one or more PNG frames into a standard binary Windows ICO file.
 * Header: 6 bytes ICONDIR + 16 bytes ICONDIRENTRY per frame + raw PNG payloads.
 */
export function encodeIco(frames: IcoFrameInput[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error("ICO oluşturmak için en az bir görsel karesi gerekli.");
  }

  const headerSize = 6 + frames.length * 16;
  const totalDataSize = frames.reduce((sum, f) => sum + f.pngBytes.length, 0);
  const out = new Uint8Array(headerSize + totalDataSize);
  const view = new DataView(out.buffer);

  // ICONDIR
  view.setUint16(0, 0, true); // reserved = 0
  view.setUint16(2, 1, true); // type = 1 (ICO)
  view.setUint16(4, frames.length, true); // image count

  let dataOffset = headerSize;
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const entryOffset = 6 + i * 16;

    const wByte = frame.width >= 256 ? 0 : Math.max(1, Math.round(frame.width));
    const hByte = frame.height >= 256 ? 0 : Math.max(1, Math.round(frame.height));

    out[entryOffset + 0] = wByte; // bWidth
    out[entryOffset + 1] = hByte; // bHeight
    out[entryOffset + 2] = 0; // bColorCount (0 = >=256 colors)
    out[entryOffset + 3] = 0; // bReserved
    view.setUint16(entryOffset + 4, 1, true); // wPlanes
    view.setUint16(entryOffset + 6, 32, true); // wBitCount (32-bit RGBA)
    view.setUint32(entryOffset + 8, frame.pngBytes.length, true); // dwBytesInRes
    view.setUint32(entryOffset + 12, dataOffset, true); // dwImageOffset

    out.set(frame.pngBytes, dataOffset);
    dataOffset += frame.pngBytes.length;
  }

  return out;
}
