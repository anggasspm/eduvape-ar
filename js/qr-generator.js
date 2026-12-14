/**
 * qr-generator.js
 * Generator QR Code SVG murni (tanpa dependensi eksternal, offline-ready, ISO/IEC 18004 Byte Mode, EC Level M).
 * Mendukung URL hingga ~150 karakter (versi 1–8) untuk kebutuhan kartu target cetak EduVape AR.
 */

(function (global) {
  // Tabel GF(256) dengan polinomial primitif 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
      rem[ecLen - 1] = 0;
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return rem;
  }

  // Konfigurasi Versi 1–8, Error Correction Level M (cukup hingga 152 byte UTF-8)
  // [version, totalDataBytes, ecBytesPerBlock, numBlocks, alignmentCoords]
  const VERSIONS_M = [
    [1, 16, 10, 1, []],
    [2, 28, 16, 1, [6, 18]],
    [3, 44, 26, 1, [6, 22]],
    [4, 64, 18, 2, [6, 26]],
    [5, 86, 24, 2, [6, 30]],
    [6, 108, 16, 4, [6, 34]],
    [7, 124, 18, 4, [6, 22, 38]],
    [8, 154, 22, 4, [6, 24, 42]],
  ];

  function pickVersion(byteLen) {
    for (const v of VERSIONS_M) {
      // Overhead Byte Mode: 4 bit mode + 8 bit len + 4 bit terminator = 2 byte
      if (byteLen + 2 <= v[1]) return v;
    }
    return VERSIONS_M[VERSIONS_M.length - 1];
  }

  function encodeData(bytes, totalDataBytes) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);

    const maxBits = totalDataBytes * 8;
    const term = Math.min(4, maxBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    const out = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      out.push(byte);
    }
    const pads = [0xec, 0x11];
    let p = 0;
    while (out.length < totalDataBytes) {
      out.push(pads[p++ % 2]);
    }
    return new Uint8Array(out);
  }

  function interleave(dataBytes, ecPerBlock, numBlocks) {
    const baseLen = Math.floor(dataBytes.length / numBlocks);
    const extra = dataBytes.length % numBlocks;
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < numBlocks; b++) {
      const len = baseLen + (b >= numBlocks - extra ? 1 : 0);
      const slice = dataBytes.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, ecPerBlock));
    }
    const res = [];
    const maxDataLen = baseLen + (extra > 0 ? 1 : 0);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < numBlocks; b++) {
        if (i < dataBlocks[b].length) res.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < numBlocks; b++) {
        res.push(ecBlocks[b][i]);
      }
    }
    return new Uint8Array(res);
  }

  function buildMatrix(text) {
    const encoder = new TextEncoder();
    const rawBytes = encoder.encode(text).slice(0, 150);
    const [ver, totalData, ecPerBlock, numBlocks, align] = pickVersion(rawBytes.length);
    const size = ver * 4 + 17;

    const modules = Array.from({ length: size }, () => new Int8Array(size)); // 0 empty, 1 light, 2 dark
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    function setFunc(r, c, dark) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      modules[r][c] = dark ? 2 : 1;
      isFunc[r][c] = 1;
    }

    function drawFinder(r, c) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
          const dark =
            (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
            (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
          setFunc(rr, cc, dark);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    for (const r of align) {
      for (const c of align) {
        if (isFunc[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(r + dr, c + dc, dark);
          }
        }
      }
    }

    // Reserve format & version info areas
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    for (let i = size - 8; i < size; i++) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
    setFunc(size - 8, 8, true); // Dark module

    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(a, b, dark);
        setFunc(b, a, dark);
      }
    }

    // Place data bits (zigzag) + Mask 0: (r + c) % 2 === 0
    const codewords = interleave(encodeData(rawBytes, totalData), ecPerBlock, numBlocks);
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const upward = ((right + 1) & 2) === 0;
      for (let vert = 0; vert < size; vert++) {
        const r = upward ? size - 1 - vert : vert;
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          if (isFunc[r][c]) continue;
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          if ((r + c) % 2 === 0) dark = !dark; // Mask 0
          modules[r][c] = dark ? 2 : 1;
        }
      }
    }

    // Format info for EC Level M (00) + Mask 0 (000) -> data = 0b00000 -> BCH + XOR 0x5412 = 0x5412
    const fmtBits = 0x5412;
    for (let i = 0; i <= 5; i++) setFunc(8, i, ((fmtBits >>> (14 - i)) & 1) === 1);
    setFunc(8, 7, ((fmtBits >>> 8) & 1) === 1);
    setFunc(8, 8, ((fmtBits >>> 7) & 1) === 1);
    setFunc(7, 8, ((fmtBits >>> 6) & 1) === 1);
    for (let i = 0; i <= 5; i++) setFunc(5 - i, 8, ((fmtBits >>> (5 - i)) & 1) === 1);

    for (let i = 0; i < 8; i++) setFunc(8, size - 1 - i, ((fmtBits >>> i) & 1) === 1);
    for (let i = 0; i < 7; i++) setFunc(size - 1 - i, 8, ((fmtBits >>> (14 - i)) & 1) === 1);

    return { size, modules };
  }

  function renderQRCodeSVG(text, fg = "#151B19", bg = "#FFFFFF") {
    const { size, modules } = buildMatrix(text || "https://example.com");
    const quiet = 3;
    const dim = size + quiet * 2;
    let paths = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (modules[r][c] === 2) {
          paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="Kode QR EduVape AR"><rect width="${dim}" height="${dim}" fill="${bg}"/><path d="${paths}" fill="${fg}"/></svg>`;
  }

  global.EduVapeQR = {
    renderQRCodeSVG,
  };
})(window);
