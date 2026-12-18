"use strict";
(() => {
  const poem = $("#poem"),
    author = $("#author"),
    card = $("#card"),
    ctx = card.getContext("2d");
  const save = $("#save"),
    listen = $("#listen"),
    status = $("#status");
  // Local file URLs can taint an export canvas. Use embedded artwork,
  // paper and fonts here, so exporting also works without a server.
  const background = document.createElement("canvas");
  background.width = 1800;
  background.height = 1040;
  const bg = background.getContext("2d");
  const editions = [
    ["Avorio", "#f7f4ed", black, red, "fiore-manoscritto"],
    ["Notte", black, "#f7f4ed", "#d9b866", "volto-oro"],
    ["Cremisi", red, "#fffaf2", "#fffaf2", "folla-urbana"],
  ];
  let edition = 0,
    accent = red,
    ink = black;
  const title = $("#titleText"),
    type = $("#typeface"),
    align = $("#alignment");
  const art = new Map();
  function loadPrintArt() {
    for (const [, , , , name] of editions) {
      const img = new Image();
      img.onload = () => {
        art.set(name, img);
        if (art.size === editions.length) window.printArtReady = true;
        if (name === editions[edition][4]) compose();
      };
      img.src = window.embeddedArt[name];
    }
  }
  function compose() {
    const [name, paper, foreground, color, key] = editions[edition];
    accent = color;
    ink = foreground;
    card.setAttribute("aria-label", "Cartolina poetica, edizione " + name);
    bg.save();
    bg.fillStyle = paper;
    bg.fillRect(0, 0, 1800, 1040);
    bg.globalAlpha = edition ? 0.21 : 0.12;
    bg.globalCompositeOperation = edition ? "soft-light" : "multiply";
    bg.fillStyle = bg.createPattern(paperTile, "repeat");
    bg.fillRect(0, 0, 1800, 1040);
    bg.restore();
    const image = art.get(key);
    bg.save();
    if (image) {
      if (!edition) {
        bg.globalCompositeOperation = "multiply";
        bg.drawImage(image, 1488, -56, 326, 441);
      }
      if (edition === 1) {
        bg.globalCompositeOperation = "screen";
        bg.globalAlpha = 0.62;
        bg.drawImage(image, -201, 378, 518, 648);
      }
      if (edition === 2) {
        bg.globalCompositeOperation = "multiply";
        bg.globalAlpha = 0.36;
        bg.drawImage(image, 0, 477, 1800, 600);
      }
    }
    bg.restore();
    render();
  }
  ctx.textAlign = "center";
  function drawWave(text) {
    waveY = new Float32Array(1121);
    const chars = Array.from(text || " "),
      hash = chars.reduce((v, ch) => Math.imul(v ^ ch.codePointAt(0), 16777619) >>> 0, 2166136261);
    const rand = randomStream(hash);
    const peaks = Array.from(
      { length: 57 },
      (_, i) => (i % 2 ? 1 : -1) * Math.pow(sin((PI * i) / 56), 2) * (14 + rand() * 83),
    );
    ctx.beginPath();
    for (let i = 0; i <= 1120; i++) {
      const u = i / 1120,
        j = Math.min(55, Math.floor(u * 56)),
        t = u * 56 - j;
      const height = lerp(peaks[j], peaks[j + 1], (1 - cos(t * PI)) / 2);
      waveY[i] = 317 + height * 0.76 + sin(u * 37 + (hash % 5)) * 6;
      ctx.lineTo(115 + u * 1570, waveY[i]);
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }
  function fit(text) {
    const lineWidth = edition === 1 ? 1160 : 1330;
    for (let size = [83, 65, 58][type.selectedIndex]; size >= 26; size -= 2) {
      ctx.font =
        (type.selectedIndex === 0 ? "italic " : "") +
        size +
        "px " +
        ["Cormorant", "Bodoni", "Manrope"][type.selectedIndex] +
        ", Georgia, serif";
      const lines = [];
      for (const row of text.split("\n")) {
        let str = "";
        for (const word of row.split(/\s+/)) {
          const test = str ? str + " " + word : word;
          if (ctx.measureText(test).width <= lineWidth) {
            str = test;
            continue;
          }
          if (str) lines.push(str);
          str = "";
          for (const ch of word) {
            if (ctx.measureText(str + ch).width > lineWidth) {
              lines.push(str);
              str = "";
            }
            str += ch;
          }
        }
        lines.push(str);
      }
      if (lines.length * size * 1.14 <= 390) return { size, lines };
    }
    return null;
  }
  function render() {
    const text = poem.value.trim();
    $("#count").textContent = poem.value.length + " / 360";
    ctx.drawImage(background, 0, 0);
    ctx.font = "60px Bodoni, Georgia, serif";
    ctx.fillStyle = ink;
    ctx.fillText(title.value.trim(), 900, 181, 1080);
    drawWave(text);
    ctx.fillStyle = ink;
    const layout = fit(text);
    save.disabled = !text || !layout;
    listen.disabled = !text;
    status.textContent = !text
      ? "Scrivi almeno un verso."
      : !layout
        ? "Troppi a capo per la cartolina. Riduci il numero di righe per scaricarla."
        : "";
    if (layout) {
      const { lines, size } = layout;
      ctx.save();
      ctx.textAlign = align.value;
      const anchor =
        align.value === "center"
          ? 900
          : align.value === "left"
            ? edition === 1
              ? 320
              : 235
            : edition === 1
              ? 1480
              : 1565;
      lines.forEach((s, i) =>
        ctx.fillText(s, anchor, 609 + (i - (lines.length - 1) / 2) * size * 1.14 + size * 0.3),
      );
      ctx.restore();
    }
    ctx.font = "700 30px Manrope, sans-serif";
    ctx.fillStyle = accent;
    ctx.fillText(author.value.trim(), 900, 872, 1380);
    ctx.font = "23px Manrope, sans-serif";
    ctx.fillStyle = ink;
    if ($("#credits").checked)
      ctx.fillText(
        "L’urlo di una generazione   ·   Liceo Regina Maria Adelaide   ·   A.S. 2026/2027",
        900,
        958,
      );
  }
  poem.oninput = () => {
    sound.stop();
    render();
  };
  $("#credits").onchange = render;
  author.oninput = render;
  // One overlay for playback. The print canvas stays unchanged even during a download.
  const beatCanvas = $("#pulse"),
    beatCtx = beatCanvas.getContext("2d");
  let waveY;
  function pulse(beat) {
    beatCtx.clearRect(0, 0, 1800, 250);
    if (!beat || !waveY) return;
    const last = beat.index === beat.total - 1;
    const advance = reduced || last ? 0 : beat.phase;
    const pos = clamp((beat.index + 0.5 + advance) / beat.total);
    const x = 115 + pos * 1570;
    const sample = pos * (waveY.length - 1);
    const index = Math.floor(sample);
    const center = lerp(waveY[index], waveY[Math.min(index + 1, waveY.length - 1)], sample - index);
    const energy = reduced ? 0.42 : ease(0, 0.12, beat.phase) * Math.exp(-beat.phase * 3.1);
    const y = center - 192;
    const glow = beatCtx.createRadialGradient(x, y, 0, x, y, 66 + energy * 60);
    glow.addColorStop(0, "#fff9cf");
    glow.addColorStop(0.18, "#c29b40cc");
    glow.addColorStop(1, "#c29b4000");
    beatCtx.fillStyle = glow;
    beatCtx.fillRect(x - 130, y - 130, 260, 260);
    beatCtx.beginPath();
    for (let i = Math.max(0, index - 120); i <= Math.min(1120, index + 120); i++) {
      const delta = (i - index) / 120;
      const weight = (1 - delta * delta) ** 2;
      beatCtx.lineTo(
        115 + (i / (waveY.length - 1)) * 1570,
        waveY[i] - 192 + (waveY[i] - 317) * energy * weight * 0.18,
      );
    }
    beatCtx.strokeStyle = accent;
    beatCtx.lineWidth = 4 + energy * 6;
    beatCtx.stroke();
    beatCtx.beginPath();
    beatCtx.arc(x, y + (center - 317) * energy * 0.18, 10 + energy * 15, 0, 2 * PI);
    beatCtx.fillStyle = accent;
    beatCtx.fill();
    beatCtx.strokeStyle = "#fff9ed";
    beatCtx.lineWidth = 3;
    beatCtx.stroke();
  }
  listen.onclick = () => {
    if (listen.getAttribute("aria-pressed") === "false") {
      const box = card.getBoundingClientRect();
      if (box.top + box.height * 0.47 > innerHeight) {
        card.scrollIntoView({ block: "center", behavior: reduced ? "instant" : "smooth" });
      }
    }
    sound.play(poem.value.trim(), pulse);
  };

  save.onclick = () => {
    render();
    if (save.disabled) return;
    const link = document.createElement("a");
    link.download = "la-mia-cartolina-poetica.png";
    link.href = card.toDataURL("image/png");
    document.body.append(link);
    link.click();
    link.remove();
    status.textContent = "Cartolina pronta in formato PNG, 1800 × 1040 px.";
  };
  const choices = [...document.querySelectorAll("[data-art]")];
  function choose(n) {
    edition = n;
    choices.forEach((button, i) => button.setAttribute("aria-pressed", String(i === n)));
    compose();
  }
  choices.forEach((button, i) => (button.onclick = () => choose(i)));
  title.oninput = type.onchange = align.onchange = render;
  $("#surprise").onclick = () => {
    type.selectedIndex = (type.selectedIndex + 1 + Math.floor(Math.random() * 2)) % 3;
    align.selectedIndex = Math.floor(Math.random() * 3);
    choose((edition + 1 + Math.floor(Math.random() * 2)) % 3);
  };
  const prompts = [
    "Se il rumore della città sparisse per un minuto, cosa sentiresti?",
    "Scrivi tre versi che iniziano con «Vorrei dirti».",
    "Quale parola porteresti con te in volo?",
    "Descrivi casa senza nominare un luogo.",
    "Che voce avrebbe il tuo silenzio?",
  ];
  let idea = 0;
  $("#inspire").onclick = () => {
    $("#prompt").hidden = false;
    $("#prompt").textContent = prompts[idea++ % prompts.length];
  };
  $("#enlarge").onclick = () => {
    $("#gallery canvas").getContext("2d").drawImage(card, 0, 0);
    $("#gallery").showModal();
  };
  $("#shut").onclick = () => $("#gallery").close();
  compose();
  if (window.embeddedArt) loadPrintArt();
  else {
    fallback ||= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "fallback.js";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    fallback.then(loadPrintArt).catch(() => {
      fallback = null;
    });
  }
  document.fonts.ready.then(render);
})();
