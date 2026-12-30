/* Free tools — everything runs locally in the browser. No uploads, no tracking. */
(function () {
  "use strict";
  var lang = document.documentElement.lang === "en" ? "en" : "ar";
  var T = {
    ar: { before: "الحجم قبل", after: "الحجم بعد", download: "تنزيل الصورة", saved: "وفّرت",
          pick: "اختر صورة أولًا", years: "سنة", months: "شهر", days: "يوم",
          totalDays: "مجموع الأيام", nextBirthday: "عيد ميلادك القادم بعد", day: "يوم",
          nisab: "النصاب", zakatable: "المال الخاضع للزكاة", zakatDue: "الزكاة المستحقة (2.5%)",
          belowNisab: "مالك أقل من النصاب، فلا زكاة مستحقة في هذه الحسابات.",
          hijri: "التاريخ الهجري", gregorian: "التاريخ الميلادي", invalid: "تأكد من التاريخ المدخل" },
    en: { before: "Size before", after: "Size after", download: "Download image", saved: "You saved",
          pick: "Choose an image first", years: "years", months: "months", days: "days",
          totalDays: "Total days", nextBirthday: "Your next birthday is in", day: "days",
          nisab: "Nisab threshold", zakatable: "Zakatable wealth", zakatDue: "Zakat due (2.5%)",
          belowNisab: "Your wealth is below the nisab, so no zakat is due on these figures.",
          hijri: "Hijri date", gregorian: "Gregorian date", invalid: "Please check the date entered" }
  }[lang];

  function fmtBytes(n) {
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }
  function fmtNum(n) { return n.toLocaleString(lang === "ar" ? "ar-EG" : "en-US", { maximumFractionDigits: 2 }); }
  function el(id) { return document.getElementById(id); }
  function showResult(html) { var r = el("result"); r.innerHTML = html; r.classList.add("show"); }

  /* ---------- shared image loading ---------- */
  function loadImage(file, cb) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () { cb(img, url); };
    img.src = url;
  }
  function setupDrop(onFile) {
    var drop = el("drop"), input = el("file");
    if (!drop) return;
    drop.addEventListener("click", function () { input.click(); });
    input.addEventListener("change", function () { if (input.files[0]) onFile(input.files[0]); });
    ["dragover", "dragenter"].forEach(function (e) {
      drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add("over"); });
    });
    ["dragleave", "drop"].forEach(function (e) {
      drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove("over"); });
    });
    drop.addEventListener("drop", function (ev) {
      var f = ev.dataTransfer.files[0]; if (f) onFile(f);
    });
  }
  function renderToBlob(img, maxWidth, type, quality, cb) {
    var scale = maxWidth && img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    var ctx = canvas.getContext("2d");
    if (type === "image/jpeg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(cb, type, quality);
  }
  function downloadLink(blob, filename) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.className = "btn";
    a.textContent = T.download;
    return a;
  }

  /* ---------- 1) image compressor ---------- */
  if (el("tool-compress")) {
    var currentFile = null;
    setupDrop(function (file) {
      currentFile = file;
      el("filename").textContent = file.name + " — " + fmtBytes(file.size);
      compress();
    });
    ["quality", "maxwidth", "format"].forEach(function (id) {
      el(id).addEventListener("input", function () {
        el("quality-val").textContent = el("quality").value + "%";
        if (currentFile) compress();
      });
    });
    function compress() {
      loadImage(currentFile, function (img) {
        var type = el("format").value;
        renderToBlob(img, parseInt(el("maxwidth").value, 10) || 0, type,
          parseInt(el("quality").value, 10) / 100, function (blob) {
            var saved = currentFile.size - blob.size;
            var pct = currentFile.size ? Math.round(saved / currentFile.size * 100) : 0;
            var ext = type === "image/webp" ? "webp" : "jpg";
            showResult(
              '<div class="kv"><span>' + T.before + '</span><b>' + fmtBytes(currentFile.size) + '</b></div>' +
              '<div class="kv"><span>' + T.after + '</span><b>' + fmtBytes(blob.size) + '</b></div>' +
              (saved > 0 ? '<p class="big">' + T.saved + " " + pct + "%</p>" : "") +
              '<div id="dl"></div>');
            el("dl").appendChild(downloadLink(blob, "compressed." + ext));
            var prev = el("preview");
            prev.src = URL.createObjectURL(blob); prev.style.display = "block";
          });
      });
    }
  }

  /* ---------- 2) image converter ---------- */
  if (el("tool-convert")) {
    var convFile = null;
    setupDrop(function (file) {
      convFile = file;
      el("filename").textContent = file.name + " — " + fmtBytes(file.size);
      convert();
    });
    el("format").addEventListener("change", function () { if (convFile) convert(); });
    function convert() {
      loadImage(convFile, function (img) {
        var type = el("format").value;
        var ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[type];
        renderToBlob(img, 0, type, 0.92, function (blob) {
          showResult('<div class="kv"><span>' + T.before + '</span><b>' + fmtBytes(convFile.size) +
            '</b></div><div class="kv"><span>' + T.after + '</span><b>' + fmtBytes(blob.size) +
            '</b></div><div id="dl"></div>');
          var base = convFile.name.replace(/\.[^.]+$/, "") || "image";
          el("dl").appendChild(downloadLink(blob, base + "." + ext));
          var prev = el("preview");
          prev.src = URL.createObjectURL(blob); prev.style.display = "block";
        });
      });
    }
  }

  /* ---------- 3) QR generator ---------- */
  if (el("tool-qr")) {
    function drawQR() {
      var text = el("qrtext").value.trim();
      var canvas = el("qrcanvas"), ctx = canvas.getContext("2d");
      if (!text) { ctx.clearRect(0, 0, canvas.width, canvas.height); el("result").classList.remove("show"); return; }
      var matrix;
      try { matrix = window.QREncode(text); }
      catch (e) { showResult("<p>" + e.message + "</p>"); return; }
      var n = matrix.length, border = 4, scale = Math.floor(640 / (n + border * 2));
      canvas.width = canvas.height = (n + border * 2) * scale;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#17203a";
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++)
        if (matrix[y][x]) ctx.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
      canvas.toBlob(function (blob) {
        showResult('<div id="dl"></div>');
        var a = downloadLink(blob, "qr-code.png");
        a.textContent = lang === "ar" ? "تنزيل رمز QR" : "Download QR code";
        el("dl").appendChild(a);
      }, "image/png");
    }
    el("qrtext").addEventListener("input", drawQR);
    drawQR();
  }

  /* ---------- 4) Hijri <-> Gregorian ---------- */
  var hijriFmt = null;
  try { hijriFmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric", month: "numeric", year: "numeric" }); }
  catch (e) { /* older browser */ }
  function gregToHijri(date) {
    var parts = {};
    hijriFmt.formatToParts(date).forEach(function (p) { parts[p.type] = parseInt(p.value, 10); });
    return { y: parts.year, m: parts.month, d: parts.day };
  }
  function hijriToGreg(hy, hm, hd) {
    // binary search a Gregorian day whose Hijri date matches
    var lo = Date.UTC(622, 6, 16), hi = Date.UTC(2200, 0, 1), day = 86400000;
    function key(h) { return h.y * 10000 + h.m * 100 + h.d; }
    var target = hy * 10000 + hm * 100 + hd;
    while (lo <= hi) {
      var mid = Math.floor((lo + hi) / 2 / day) * day;
      var h = gregToHijri(new Date(mid + 12 * 3600000));
      var k = key(h);
      if (k === target) return new Date(mid);
      if (k < target) lo = mid + day; else hi = mid - day;
    }
    return null;
  }
  if (el("tool-hijri")) {
    var today = new Date();
    el("gdate").value = today.toISOString().slice(0, 10);
    function fromGreg() {
      var v = el("gdate").value; if (!v || !hijriFmt) return;
      var d = new Date(v + "T12:00:00");
      var h = gregToHijri(d);
      el("hy").value = h.y; el("hm").value = h.m; el("hd").value = h.d;
      var label = new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-ca-islamic-umalqura" : "en-u-ca-islamic-umalqura",
        { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
      showResult('<p class="note">' + T.hijri + '</p><p class="big">' + label + "</p>");
    }
    function fromHijri() {
      var hy = +el("hy").value, hm = +el("hm").value, hd = +el("hd").value;
      if (!hy || hm < 1 || hm > 12 || hd < 1 || hd > 30 || !hijriFmt) { showResult("<p>" + T.invalid + "</p>"); return; }
      var g = hijriToGreg(hy, hm, hd);
      if (!g) { showResult("<p>" + T.invalid + "</p>"); return; }
      el("gdate").value = g.toISOString().slice(0, 10);
      var label = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB",
        { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(g);
      showResult('<p class="note">' + T.gregorian + '</p><p class="big">' + label + "</p>");
    }
    el("gdate").addEventListener("change", fromGreg);
    ["hy", "hm", "hd"].forEach(function (id) { el(id).addEventListener("change", fromHijri); });
    fromGreg();
  }

  /* ---------- 5) zakat calculator ---------- */
  function calcZakat(v) {
    var assets = (v.cash || 0) + (v.goldGrams || 0) * (v.goldPrice || 0) +
      (v.silverGrams || 0) * (v.silverPrice || 0) + (v.trade || 0) + (v.other || 0);
    var net = Math.max(0, assets - (v.debts || 0));
    var nisab = v.nisabBasis === "silver" ? 595 * (v.silverPrice || 0) : 85 * (v.goldPrice || 0);
    return { net: net, nisab: nisab, due: nisab > 0 && net >= nisab ? net * 0.025 : 0 };
  }
  if (el("tool-zakat")) {
    function update() {
      var num = function (id) { return parseFloat(el(id).value) || 0; };
      var r = calcZakat({
        cash: num("cash"), goldGrams: num("gold-grams"), goldPrice: num("gold-price"),
        silverGrams: num("silver-grams"), silverPrice: num("silver-price"),
        trade: num("trade"), other: num("other"), debts: num("debts"),
        nisabBasis: el("nisab-basis").value
      });
      showResult(
        '<div class="kv"><span>' + T.zakatable + '</span><b>' + fmtNum(r.net) + '</b></div>' +
        '<div class="kv"><span>' + T.nisab + '</span><b>' + fmtNum(r.nisab) + '</b></div>' +
        (r.due > 0
          ? '<p class="note">' + T.zakatDue + '</p><p class="big">' + fmtNum(r.due) + "</p>"
          : "<p>" + T.belowNisab + "</p>"));
    }
    document.querySelectorAll("#tool-zakat input, #tool-zakat select").forEach(function (i) {
      i.addEventListener("input", update);
    });
    update();
  }

  /* ---------- 6) age calculator ---------- */
  function calcAge(birth, now) {
    var y = now.getFullYear() - birth.getFullYear();
    var m = now.getMonth() - birth.getMonth();
    var d = now.getDate() - birth.getDate();
    if (d < 0) { m--; d += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
    if (m < 0) { y--; m += 12; }
    var totalDays = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(birth.getFullYear(), birth.getMonth(), birth.getDate())) / 86400000);
    var next = new Date(now.getFullYear(), birth.getMonth(), birth.getDate());
    if (next <= now) next = new Date(now.getFullYear() + 1, birth.getMonth(), birth.getDate());
    var toNext = Math.ceil((next - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    return { y: y, m: m, d: d, totalDays: totalDays, toNext: toNext };
  }
  if (el("tool-age")) {
    el("birth").addEventListener("change", function () {
      var v = el("birth").value; if (!v) return;
      var a = calcAge(new Date(v + "T12:00:00"), new Date());
      if (a.y < 0) { showResult("<p>" + T.invalid + "</p>"); return; }
      showResult('<p class="big">' + a.y + " " + T.years + " · " + a.m + " " + T.months + " · " + a.d + " " + T.days + "</p>" +
        '<div class="kv"><span>' + T.totalDays + '</span><b>' + fmtNum(a.totalDays) + "</b></div>" +
        '<div class="kv"><span>' + T.nextBirthday + '</span><b>' + a.toNext + " " + T.day + "</b></div>");
    });
  }

  // exposed for logic tests
  if (typeof module !== "undefined") module.exports = { calcZakat: calcZakat, calcAge: calcAge, gregToHijri: gregToHijri, hijriToGreg: hijriToGreg };
})();
