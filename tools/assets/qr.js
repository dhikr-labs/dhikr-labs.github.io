/* Minimal QR encoder: byte mode, error-correction level M, versions 1-10.
   Written for this site; no external dependencies. */
(function (global) {
  "use strict";
  // [totalCodewords, ecPerBlock, [[blockCount, dataCodewordsPerBlock], ...]]
  var TABLE = {
    1: [26, 10, [[1, 16]]],
    2: [44, 16, [[1, 28]]],
    3: [70, 26, [[1, 44]]],
    4: [100, 18, [[2, 32]]],
    5: [134, 24, [[2, 43]]],
    6: [172, 16, [[4, 27]]],
    7: [196, 18, [[4, 31]]],
    8: [242, 22, [[2, 38], [2, 39]]],
    9: [292, 22, [[3, 36], [2, 37]]],
    10: [346, 26, [[4, 43], [1, 44]]]
  };
  var ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };
  var REMAINDER = {1:0,2:7,3:7,4:7,5:7,6:7,7:0,8:0,9:0,10:0};

  // GF(256) tables
  var EXP = new Array(512), LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();
  function gfMul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }

  function rsGenerator(deg) {
    var poly = [1];
    for (var i = 0; i < deg; i++) {
      var next = new Array(poly.length + 1).fill(0);
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= gfMul(poly[j], EXP[i]);
        next[j + 1] ^= poly[j];
      }
      poly = next;
    }
    return poly; // coefficients, lowest degree first
  }
  function rsRemainder(data, gen) {
    var deg = gen.length - 1;
    var res = new Array(deg).fill(0);
    data.forEach(function (b) {
      var factor = b ^ res.shift();
      res.push(0);
      for (var i = 0; i < deg; i++) res[i] ^= gfMul(gen[deg - 1 - i], factor);
    });
    return res;
  }

  function dataCapacity(version) {
    return TABLE[version][2].reduce(function (s, g) { return s + g[0] * g[1]; }, 0);
  }

  function encodeData(bytes, version) {
    var capBits = dataCapacity(version) * 8;
    var bits = [];
    function push(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); }
    push(0x4, 4); // byte mode
    push(bytes.length, version >= 10 ? 16 : 8);
    bytes.forEach(function (b) { push(b, 8); });
    var term = Math.min(4, capBits - bits.length);
    for (var i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var pads = [0xec, 0x11], p = 0;
    while (bits.length < capBits) { push(pads[p++ % 2], 8); }
    var out = [];
    for (var j = 0; j < bits.length; j += 8) {
      var v = 0; for (var k = 0; k < 8; k++) v = (v << 1) | bits[j + k];
      out.push(v);
    }
    return out;
  }

  function interleave(data, version) {
    var spec = TABLE[version], ecLen = spec[1], gen = rsGenerator(ecLen);
    var blocks = [], pos = 0;
    spec[2].forEach(function (g) {
      for (var i = 0; i < g[0]; i++) {
        var block = data.slice(pos, pos + g[1]); pos += g[1];
        blocks.push({ data: block, ec: rsRemainder(block, gen) });
      }
    });
    var out = [], maxData = Math.max.apply(null, blocks.map(function (b) { return b.data.length; }));
    for (var i = 0; i < maxData; i++) blocks.forEach(function (b) { if (i < b.data.length) out.push(b.data[i]); });
    for (var j = 0; j < ecLen; j++) blocks.forEach(function (b) { out.push(b.ec[j]); });
    return out;
  }

  function makeMatrix(version) {
    var size = version * 4 + 17;
    var m = [], reserved = [];
    for (var y = 0; y < size; y++) { m.push(new Array(size).fill(0)); reserved.push(new Array(size).fill(false)); }
    function set(x, y, v) { if (x >= 0 && x < size && y >= 0 && y < size) { m[y][x] = v; reserved[y][x] = true; } }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, (d !== 2 && d !== 4) ? 1 : 0);
      }
    }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    for (var i = 8; i < size - 8; i++) { set(i, 6, i % 2 === 0 ? 1 : 0); set(6, i, i % 2 === 0 ? 1 : 0); }
    var centers = ALIGN[version];
    centers.forEach(function (cy) { centers.forEach(function (cx) {
      if ((cx < 9 && cy < 9) || (cx > size - 10 && cy < 9) || (cx < 9 && cy > size - 10)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++)
        set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0);
    }); });
    // reserve format info areas
    for (var a = 0; a < 9; a++) { if (!reserved[8][a]) set(a, 8, 0); if (!reserved[a][8]) set(8, a, 0); }
    for (var b = 0; b < 8; b++) { set(size - 1 - b, 8, 0); set(8, size - 1 - b, 0); }
    set(8, size - 8, 1); // dark module
    if (version >= 7) {
      for (var v = 0; v < 6; v++) for (var w = 0; w < 3; w++) {
        set(size - 11 + w, v, 0); set(v, size - 11 + w, 0);
      }
    }
    return { m: m, reserved: reserved, size: size };
  }

  function placeData(mat, codewords, version) {
    var bits = [];
    codewords.forEach(function (b) { for (var i = 7; i >= 0; i--) bits.push((b >> i) & 1); });
    for (var r = 0; r < REMAINDER[version]; r++) bits.push(0);
    var size = mat.size, idx = 0, upward = true;
    for (var x = size - 1; x > 0; x -= 2) {
      if (x === 6) x--;
      for (var n = 0; n < size; n++) {
        var y = upward ? size - 1 - n : n;
        for (var dx = 0; dx < 2; dx++) {
          var xx = x - dx;
          if (!mat.reserved[y][xx]) mat.m[y][xx] = idx < bits.length ? bits[idx++] : 0;
        }
      }
      upward = !upward;
    }
  }

  var MASKS = [
    function (x, y) { return (x + y) % 2 === 0; },
    function (x, y) { return y % 2 === 0; },
    function (x) { return x % 3 === 0; },
    function (x, y) { return (x + y) % 3 === 0; },
    function (x, y) { return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0; },
    function (x, y) { var p = x * y; return p % 2 + p % 3 === 0; },
    function (x, y) { var p = x * y; return (p % 2 + p % 3) % 2 === 0; },
    function (x, y) { return ((x + y) % 2 + (x * y) % 3) % 2 === 0; }
  ];

  function formatBits(mask) {
    var data = (0x0 << 3) | mask; // EC level M = 00
    var d = data << 10, g = 0x537;
    for (var i = 14; i >= 10; i--) if (d & (1 << i)) d ^= g << (i - 10);
    return ((data << 10) | d) ^ 0x5412;
  }
  function versionBits(version) {
    var d = version << 12, g = 0x1f25;
    for (var i = 17; i >= 12; i--) if (d & (1 << i)) d ^= g << (i - 12);
    return (version << 12) | d;
  }

  function applyMaskAndFormat(base, mask, version) {
    var size = base.size;
    var m = base.m.map(function (row) { return row.slice(); });
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++)
      if (!base.reserved[y][x] && MASKS[mask](x, y)) m[y][x] ^= 1;
    var fmt = formatBits(mask);
    function bit(i) { return (fmt >> i) & 1; }
    // first copy
    var coords1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    coords1.forEach(function (c, i) { m[c[1]][c[0]] = bit(14 - i); });
    // second copy
    for (var i = 0; i < 7; i++) m[size - 1 - i][8] = bit(14 - i);
    for (var j = 0; j < 8; j++) m[8][size - 8 + j] = bit(7 - j);
    m[size - 8][8] = 1;
    if (version >= 7) {
      var vb = versionBits(version);
      for (var k = 0; k < 18; k++) {
        var v = (vb >> k) & 1;
        m[Math.floor(k / 3)][size - 11 + (k % 3)] = v;
        m[size - 11 + (k % 3)][Math.floor(k / 3)] = v;
      }
    }
    return m;
  }

  function penalty(m) {
    var size = m.length, score = 0, x, y;
    // Rule 1: runs of >=5
    function runs(line) {
      var s = 0, run = 1;
      for (var i = 1; i < line.length; i++) {
        if (line[i] === line[i - 1]) run++;
        else { if (run >= 5) s += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) s += 3 + (run - 5);
      return s;
    }
    for (y = 0; y < size; y++) score += runs(m[y]);
    for (x = 0; x < size; x++) score += runs(m.map(function (r) { return r[x]; }));
    // Rule 2: 2x2 blocks
    for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++)
      if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
    // Rule 3: finder-like patterns
    var pat1 = [1,0,1,1,1,0,1,0,0,0,0], pat2 = [0,0,0,0,1,0,1,1,1,0,1];
    function matchAt(line, i, pat) { for (var k = 0; k < 11; k++) if (line[i + k] !== pat[k]) return false; return true; }
    function scan(line) {
      var s = 0;
      for (var i = 0; i + 11 <= line.length; i++)
        if (matchAt(line, i, pat1) || matchAt(line, i, pat2)) s += 40;
      return s;
    }
    for (y = 0; y < size; y++) score += scan(m[y]);
    for (x = 0; x < size; x++) score += scan(m.map(function (r) { return r[x]; }));
    // Rule 4: dark ratio
    var dark = 0;
    m.forEach(function (row) { row.forEach(function (v) { dark += v; }); });
    var percent = dark * 100 / (size * size);
    var lo = Math.floor(percent / 5) * 5, hi = lo + 5;
    score += Math.min(Math.abs(lo - 50), Math.abs(hi - 50)) / 5 * 10;
    return score;
  }

  function encode(text, forceMask) {
    var bytes = Array.from(new TextEncoder().encode(text));
    var version = 0;
    for (var v = 1; v <= 10; v++) {
      var headerBits = 4 + (v >= 10 ? 16 : 8);
      if (headerBits + bytes.length * 8 <= dataCapacity(v) * 8) { version = v; break; }
    }
    if (!version) throw new Error("Text too long for QR (max ~213 bytes)");
    var data = encodeData(bytes, version);
    var codewords = interleave(data, version);
    var base = makeMatrix(version);
    placeData(base, codewords, version);
    var best = null, bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) { if (forceMask !== undefined && mask !== forceMask) continue;
      var m = applyMaskAndFormat(base, mask, version);
      var s = penalty(m);
      if (s < bestScore) { bestScore = s; best = m; }
    }
    return best;
  }

  global.QREncode = encode;
})(typeof window !== "undefined" ? window : globalThis);
