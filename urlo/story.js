"use strict";
const $ = (selector) => document.querySelector(selector);
const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (lo, hi, x) => {
  const u = clamp((x - lo) / (hi - lo));
  return u * u * (3 - 2 * u);
};
const { PI, sin, cos, exp, abs, hypot } = Math;
const red = "#b31919",
  gold = "#c29b40",
  black = "#1a1918";

// A single fallback bundle serves missing PNGs and the portable edition.
let fallback;
function loadArt(img) {
  const name = img.dataset.img;
  if (window.embeddedArt) {
    img.src = window.embeddedArt[name];
    return;
  }
  img.onerror = () => {
    img.onerror = null;
    fallback ||= new Promise((resolve) => {
      const script = document.createElement("script");
      script.onload = resolve;
      script.src = "fallback.js";
      document.head.append(script);
    });
    fallback.then(() => (img.src = window.embeddedArt[name]));
  };
  img.src = "./assets/" + name + ".png";
}
document.querySelectorAll("[data-img]").forEach(loadArt);
function randomStream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
// Render the paper grain just once at a fixed physical scale.
const paperTile = document.createElement("canvas");
(() => {
  const r = randomStream(246),
    ctx = paperTile.getContext("2d");
  paperTile.width = paperTile.height = 512;
  const buf = ctx.createImageData(512, 512);
  for (let i = 0; i < buf.data.length; i += 4) {
    const n = 255 - r() ** 3 * 105;
    buf.data.set([n, n, n, 255], i);
  }
  ctx.putImageData(buf, 0, 0);
  for (let n = 0; n < 2450; n++) {
    ctx.fillStyle = n % 4 ? "#30180049" : "#fff9";
    ctx.fillRect(r() * 512, r() * 512, r() * 3, r() * 1.7);
  }
  const noise = document.createElement("canvas");
  noise.width = noise.height = 512;
  const pixels = ctx.getImageData(0, 0, 512, 512);
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i + 3] = 255 - pixels.data[i];
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 0;
  }
  noise.getContext("2d").putImageData(pixels, 0, 0);
  document.body.style.setProperty("--grain", "url(" + noise.toDataURL() + ")");
})();

const stage = $("#stage"),
  story = $("#story"),
  canvas = $("#ink"),
  g = canvas.getContext("2d");
const face = $("#face"),
  portrait = $("#portrait"),
  city = $("#city"),
  flower = $("#flower"),
  halo = $("#halo");
// Bake the photographic depth-of-field into two plates once per image.
function cityPlate(width, blur) {
  const plate = document.createElement("canvas");
  plate.className = "cityLayer";
  plate.width = width;
  plate.height = Math.round(width / 3);
  city.after(plate);
  function paint() {
    const ctx = plate.getContext("2d");
    ctx.save();
    ctx.filter = "grayscale(.65) blur(" + blur + "px)";
    ctx.drawImage(city, 0, 0, width, plate.height);
    ctx.restore();
    const mask = ctx.createLinearGradient(0, 0, 0, plate.height);
    mask.addColorStop(0, "transparent");
    mask.addColorStop(0.63, "black");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, width, plate.height);
  }
  if (city.naturalWidth) paint();
  else city.addEventListener("load", paint, { once: true });
  return plate;
}
const citySharp = cityPlate(2172, 0),
  citySoft = cityPlate(528, 4);
const panels = [...document.querySelectorAll(".panel")],
  rail = [...document.querySelectorAll("#rail button")];
const next = $("#next"),
  dialog = $("#contents"),
  cursor = $("#cursor"),
  motion = $("#motion");
const touchScreen = matchMedia("(pointer:coarse)");
const motionPref = matchMedia("(prefers-reduced-motion: reduce)");
let reduced = motionPref.matches;
const marks = [0, 1.22, 2.4, 5.97, 10.5];
const poems = [
  { author: "Giuseppe Ungaretti", work: "Mattina", text: "M’illumino d’immenso.", key: "d’immenso." },
  {
    author: "Eugenio Montale",
    work: "Non chiederci la parola",
    text: "ciò che non siamo, ciò che non vogliamo.",
    key: "vogliamo.",
  },
  {
    author: "Dante Alighieri",
    work: "Inferno, XXXIV",
    text: "E quindi uscimmo a riveder le stelle.",
    key: "stelle.",
  },
  {
    author: "Emily Dickinson",
    work: "“Hope” is the thing with feathers",
    text: "La speranza è quella cosa piumata",
    key: "piumata",
    translation: "Versione italiana",
  },
  { author: "Giacomo Leopardi", work: "L’infinito", text: "infinito silenzio a questa voce", key: "voce" },
];
const stops = poems.map(({ author, text }, i) => {
  const button = document.createElement("button");
  button.setAttribute("aria-label", author + " — " + text);
  button.onclick = () => go(marks[2] + i * 0.5);
  $("#phrases").append(button);
  return button;
});
const invitation = $("#invitation");
const echoes = [];
let threadStart = 0,
  threadY = 0,
  travel = 0,
  cut = 0,
  echoIndex = 0;
const sparks = ["cielo", "voce", "eco", "desiderio", "respiro", "volo", "luce"];
function echo(x) {
  const n = echoIndex++;
  echoes.push({
    x,
    born: performance.now(),
    word: sparks[n % sparks.length],
    side: n % 2 ? 1 : -1,
    act: current,
  });
  if (echoes.length > 5) echoes.shift();
}
$("#write").onclick = () => {
  $("#poem").focus({ preventScroll: true });
  $("#poem").scrollIntoView({ block: "center", behavior: reduced ? "instant" : "smooth" });
};
// Deform only the aperture of the original photograph. Sample subpixel rows
// from the same source, with zero displacement at the philtrum and chin.
const lipCtx = $("#lips").getContext("2d");
let lastBreath = -1;
function breathe(amount) {
  if (amount < 0.004 || !portrait.complete || !portrait.naturalWidth) {
    portrait.classList.remove("breathing");
    lastBreath = -1;
    return;
  }
  if (abs(amount - lastBreath) < 0.004) return;
  lastBreath = amount;
  for (let row = 0; row < 106; row++) {
    const y = 456 + row;
    const shift =
      amount *
      (3.8 * ease(500, 510, y) * (1 - ease(516, 555, y)) -
        1.25 * ease(465, 492, y) * (1 - ease(495, 504, y)));
    lipCtx.clearRect(0, row, 160, 1);
    lipCtx.drawImage(portrait, 897, y - shift, 160, 1, 0, row, 160, 1);
  }
  portrait.classList.add("breathing");
}
let W,
  H,
  D,
  unit,
  mobile,
  coverBottom,
  progress = 0,
  target = 0,
  current = -1,
  phrase = -1,
  raf,
  prev = 0,
  time = 0;
let mx = 0,
  my = 0,
  px = 0,
  py = 0,
  hot = false,
  boost = 0,
  opening = 0,
  velocity = 0;
let mouthX,
  mouthY,
  pluckedX = 0.5,
  spring = 0,
  speed = 0,
  grabbing = false,
  lastY = 0,
  lastTouch = 0;
function resize() {
  const firstLayout = unit === undefined;
  W = stage.clientWidth;
  H = stage.clientHeight;
  unit = story.offsetHeight / marks[4];
  mobile = matchMedia("(max-aspect-ratio:11/10)").matches;
  D = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3600000 / (W * H)));
  citySharp.style.width = citySoft.style.width = mobile ? "147%" : "104%";
  citySharp.style.height = citySoft.style.height = mobile ? "29%" : "41%";
  halo.style.width = halo.style.height = Math.min(W * 0.48, H * 0.46) + "px";
  canvas.width = W * D;
  canvas.height = H * D;
  g.setTransform(D, 0, 0, D, 0, 0);
  coverBottom = panels[0].offsetTop + panels[0].offsetHeight / 2;
  scrollUpdate();
  if (firstLayout) progress = target;
}
function go(pos) {
  if (dialog.open) dialog.close();
  scrollTo({ top: Math.round(unit * pos), behavior: reduced ? "instant" : "smooth" });
}
function scrollUpdate() {
  target = Math.max(0, scrollY / unit);
  if (reduced) progress = target;
  if (!raf) raf = requestAnimationFrame(frame);
}
function setMotion(value) {
  reduced = value;
  document.body.classList.toggle("reduced", reduced);
  motion.setAttribute("aria-pressed", String(value));
  motion.textContent = value ? "Riattiva animazioni" : "Riduci animazioni";
  document.body.classList.remove("custom");
  mx = my = px = py = 0;
  scrollUpdate();
}
motion.onclick = () => setMotion(!reduced);
motionPref.onchange = (e) => setMotion(e.matches);
document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => go(marks[+b.dataset.go])));
$("#index").onclick = () => dialog.showModal();
$("#close").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.clientX < dialog.getBoundingClientRect().left) dialog.close();
};
const flightStops = [5.97, 7.23, 9.18, marks[4]];
// Chromium may suppress a synthetic click immediately after a swipe.
let nextTouch,
  lastAdvance = -Infinity;
next.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch" && e.isPrimary) nextTouch = e;
});
next.addEventListener("pointercancel", () => (nextTouch = null));
next.addEventListener("pointerup", (e) => {
  const start = nextTouch;
  nextTouch = null;
  if (start?.pointerId !== e.pointerId || hypot(start.clientX - e.clientX, start.clientY - e.clientY) > 14)
    return;
  lastAdvance = performance.now();
  advance();
});
next.onclick = (e) => {
  if (e.detail && performance.now() - lastAdvance < 450) return;
  advance();
};
function advance() {
  if (current === 2 && phrase < poems.length - 1) go(marks[2] + (phrase + 1) * 0.5);
  else if (current === 3) go(flightStops.find((n) => n > target + 0.16) || marks[4]);
  else go(marks[Math.min(4, current + 1)]);
}
document.addEventListener("keydown", (e) => {
  if (
    $("#gallery").open ||
    dialog.open ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches("input,textarea,select,summary")
  )
    return;
  if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
    e.preventDefault();
    go(marks[clamp(current + (e.key === "ArrowRight" ? 1 : -1), 0, 4)]);
  }
});
function updateAct(i) {
  if (current === i) return;
  if (pull) release({ type: "actchange" });
  if (i === 4) document.body.classList.remove("custom");
  if (current >= 0 && i !== 4) sound.note([2, 4, 5, 7][i], 2.2, 0.12);
  current = i;
  panels.forEach((p, j) => (p.inert = i !== j));
  rail.forEach((b, j) =>
    j === i ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"),
  );
  document.body.classList.toggle("final", i === 4);
  document.body.classList.toggle("darkCue", i === 3);
  if (i === 4) {
    document.body.classList.remove("inCity");
    invitation.inert = true;
    cut = 0;
  }
  document.body.classList.toggle("lines", i === 2);
  next.querySelector("b").textContent = [
    "Scorri per esplorare",
    "La linea della voce",
    "Continua",
    "Vai al concorso",
    "",
  ][i];
  next.setAttribute("aria-label", next.textContent);
  next.inert = i === 4;
}
function triggerBreath() {
  boost = 1;
  velocity += 0.09;
  sound.touch(4);
  scrollUpdate();
}
let pull = null,
  coverWidth = 1,
  verseWidth = 1,
  motif = 0;
const maxPull = () => Math.min(H * 0.19, 176);
function pluck(x, power = 0.38, activate = false, direction = 1) {
  pluckedX = x;
  speed = direction * Math.min(H, 920) * (0.006 + 0.028 * power);
  echo(x);
  sound.string(x, power, activate);
  scrollUpdate();
}
$("#breathe").onclick = triggerBreath;
const playString = $("#pluck");
playString.textContent = touchScreen.matches
  ? "Suona il filo · tieni premuto"
  : "Suona il filo · tira e rilascia";
playString.onclick = () => pluck([0.29, 0.43, 0.53, 0.61, 0.72, 0.53, 0.43, 0.29][motif++ % 8], 0.74, true);

function hit(x, y, tolerance) {
  const cover = current === 0;
  if (!cover && current !== 2 && !(current === 1 && progress > 1.49)) return;
  const start = cover ? mouthX : threadStart;
  const width = cover ? coverWidth : W - start;
  const u = (x - start) / width;
  if (u <= 0 || u >= 1 || (!cover && x > start + verseWidth)) return;
  const offset = cover ? wavePoints[Math.round(u * (wavePoints.length - 1))] : 0;
  const base = cover ? mouthY : lineY(x);
  if (abs(y - base) > tolerance && abs(y - base - offset) > tolerance) return;
  return u;
}
function release(e) {
  if (!pull || (e.pointerId != null && e.pointerId !== pull.id)) return;
  const held = pull;
  pull = null;
  grabbing = false;
  if (e.type === "pointerup" && current === held.act) {
    spring = clamp(e.clientY - held.y, -maxPull(), maxPull());
    const power = clamp(abs(spring) / maxPull());
    if (power > 0.06) {
      sound.string(pluckedX, 0.28 + 0.72 * power);
      echo(pluckedX);
    } else pluck(pluckedX);
  }
  scrollUpdate();
}
function interact(e) {
  if (e.pointerType === "touch" && e.type !== "pointerup") return;
  if (pull && pull.id === e.pointerId) {
    spring = clamp(e.clientY - pull.y, -maxPull(), maxPull());
    speed = 0;
    scrollUpdate();
    return;
  }
  const down = e.type === "pointerdown" || e.type === "pointerup",
    x = e.clientX,
    y = e.clientY;
  const link = e.target.closest("button,summary,a");
  if (!reduced && e.pointerType === "mouse" && current < 4 && !dialog.open) {
    document.body.classList.add("custom");
    mx = x / W - 0.5;
    my = y / H - 0.5;
    let cx = x,
      cy = y;
    if (link) {
      const b = link.getBoundingClientRect();
      cx = lerp(cx, b.left + b.width / 2, 0.27);
      cy = lerp(cy, b.top + b.height / 2, 0.34);
    }
    cursor.style.transform = "translate3d(" + cx + "px," + cy + "px,0) translate(-50%,-50%)";
    cursor.classList.toggle("over", !!link || hot);
  } else document.body.classList.remove("custom");
  if (link || current === 4 || dialog.open) {
    hot = false;
    return;
  }
  const old = hot;
  hot = current === 1 && hypot(x - mouthX, y - mouthY) < Math.min(W * 0.25, H * 0.2);
  if (hot && (!old || down)) triggerBreath();
  if (current === 3 && down && progress < 8.5) {
    wingBeat = 1;
    sound.touch(8);
    scrollUpdate();
  }
  const u = hit(x, y, down ? (e.pointerType === "touch" ? 48 : 34) : 24);
  if (u !== undefined) {
    if (down && e.pointerType !== "touch" && e.button === 0) {
      pull = { id: e.pointerId, y, act: current };
      grabbing = true;
      pluckedX = u;
      spring = speed = 0;
      stage.setPointerCapture(e.pointerId);
      scrollUpdate();
    } else if (
      !down &&
      performance.now() - lastTouch > 115 &&
      (abs(lastY - y) > 1 || abs(u - pluckedX) > 0.06)
    ) {
      pluck(u, 0.14, false, y < lastY ? -1 : 1);
      lastTouch = performance.now();
    }
  }
  lastY = y;
}
// Let native scrolling cancel taps before playing an interaction.
const swipeStops = [0, marks[1], ...poems.map((_, i) => marks[2] + i * 0.5), 5.25, ...flightStops];
let tap;
stage.addEventListener(
  "pointerdown",
  (e) => {
    if (e.pointerType !== "touch") return;
    if (!e.isPrimary || e.target.closest("button,a,summary")) {
      tap = null;
      return;
    }
    tap = {
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      born: performance.now(),
      u: hit(e.clientX, e.clientY, 48),
      act: current,
    };
    if (tap.u !== undefined) scrollUpdate();
  },
  { passive: true },
);
addEventListener("pointercancel", () => {
  scrollUpdate();
  tap = null;
});
addEventListener(
  "pointerup",
  (e) => {
    if (tap?.id !== e.pointerId) return;
    const { x, y, born, u, act } = tap;
    scrollUpdate();
    tap = null;
    const dx = e.clientX - x,
      dy = e.clientY - y;
    if (hypot(dx, dy) < 15) {
      if (u !== undefined && act === current)
        return pluck(u, 0.36 + 0.64 * ease(110, 700, performance.now() - born));
      return interact(e);
    }
    if (
      x < 26 ||
      x > W - 26 ||
      abs(dx) < Math.max(46, W * 0.12, abs(dy) * 1.6) ||
      dialog.open ||
      current === 4
    )
      return;
    const dest =
      dx < 0
        ? swipeStops.find((n) => n > target + 0.09)
        : [...swipeStops].reverse().find((n) => n < target - 0.09);
    if (dest !== undefined) go(dest);
  },
  { passive: true },
);
addEventListener("pointermove", interact, { passive: true });
addEventListener("pointerdown", interact, { passive: true });
for (const event of ["pointerup", "pointercancel", "blur"])
  addEventListener(event, (e) => {
    release(e);
    hot = false;
  });
document.addEventListener("pointerout", (e) => {
  if (!e.relatedTarget) {
    document.body.classList.remove("custom");
    hot = false;
    mx = my = 0;
  }
});
stage.addEventListener("lostpointercapture", release);
addEventListener("scroll", scrollUpdate, { passive: true });
addEventListener("resize", resize);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) release({ type: "hidden" });
  else scrollUpdate();
});

function layer(el, opacity, x, y, scale = 1) {
  el.style.opacity = opacity;
  el.style.visibility = opacity > 0.001 ? "visible" : "hidden";
  if (opacity > 0.001) el.style.transform = "translate3d(" + x + "px," + y + "px,0) scale(" + scale + ")";
}
function film(p, dt) {
  if (reduced) {
    if (p < 0.66) p = 0;
    else if (p < 1.97) p = 1.22;
    else if (p < 4.76) p = 2.4 + clamp(Math.round((p - 2.4) * 2), 0, 4) * 0.5;
    else if (p < 5.5) p = 5.2;
    else if (p < 6.65) p = 5.97;
    else if (p < 8.35) p = 7.23;
    else p = 9.18;
  }
  const zoom = ease(0.13, 1.18, p),
    verse = ease(1.48, 2.32, p);
  const a = 1 - ease(0.13, 0.71, p),
    b = ease(0.58, 1.08, p) * (1 - ease(1.53, 2.1, p));
  const c = ease(1.83, 2.32, p) * (1 - ease(4.5, 4.97, p));
  const d = ease(5.48, 5.86, p) * (1 - ease(7.85, 8.48, p));
  const finish = ease(8.35, 9.13, p);
  updateAct(target >= 9.98 ? 4 : p < 0.66 ? 0 : p < 1.97 ? 1 : p < 4.76 ? 2 : 3);
  invitation.style.opacity = finish;
  invitation.style.visibility = finish > 0 ? "visible" : "hidden";
  invitation.style.transform = "translateY(-50%) translateY(" + (1 - finish) * 55 + "px)";
  invitation.inert = finish < 0.5 || current === 4;
  document.body.classList.toggle("inCity", p > 5.85 && p < 8.45 && current === 3);
  if (current === 3) {
    const step = p < 5.8 ? 0 : p < 7.06 ? 1 : p < 9.01 ? 2 : 3;
    if (cut !== step + 1) {
      cut = step + 1;
      const label = ["Dalla voce al volo", "Segui il volo", "Oltre la città", "Vai al concorso"][step];
      next.querySelector("b").textContent = label;
      next.setAttribute("aria-label", label);
    }
  } else cut = 0;
  document.body.classList.toggle("light", !mobile && zoom > 0.36 && verse < 0.7);
  [a, b, c, d].forEach((alpha, i) => {
    const style = panels[i].style;
    style.opacity = alpha;
    style.transform =
      i === 0
        ? "translate(-50%,-50%) translate3d(" +
          px * 9 +
          "px," +
          (py * 7 - zoom * H * 0.27) +
          "px,0) scale(" +
          (1 + zoom * 0.22) +
          ")"
        : "translateY(" + (1 - alpha) * 24 + "px)";
    style.visibility = alpha > 0.001 ? "visible" : "hidden";
  });
  const startX = (mobile ? 0.41 : 0.332) * W + px * 15,
    startY = (mobile ? 0.678 : 0.679) * H + py * 11;
  // Keep the lip seam stationary until the camera starts following the thread.
  const departure = ease(2.2, 2.98, p);
  mouthX = lerp(lerp(startX, (mobile ? 0.08 : 0.18) * W, verse), -W * 0.26, departure);
  mouthY = lerp(startY, (mobile ? 0.6 : 0.575) * H, verse);
  // One optical path, in the coordinates of the cover portrait.
  const s0 =
    Math.max(startX / 975, (H - startY) / 890) *
    (mobile ? 1.13 : Math.max(1.03, Math.min(1.37, (2.52 * H) / W)));
  const close = mobile ? Math.max(H * 0.00192, W * 0.00168) : Math.max(H * 0.00348, W * 0.00212);
  const f = s0 * Math.pow(close / s0, zoom) * lerp(1, 0.79, verse);
  if (mobile) {
    face.style.setProperty(
      "--fade",
      Math.max(0, (100 * (0.394 * H - mouthY + 505 * f)) / (1402 * f)) + "%",
    );
    face.style.setProperty("--soft", Math.min(12, (100 * 0.125 * H) / (1402 * f)) + "%");
  }
  layer(face, 1 - departure, mouthX - 983 * f, mouthY - 505 * f, f);
  breathe(clamp(opening) * b);
  const radius = Math.min(W * 0.48, H * 0.46);
  layer(halo, clamp(opening * 0.52 + boost * 0.26) * b, mouthX - radius * 0.54, mouthY - radius * 0.5);
  const cityX = W * (mobile ? -0.42 : -0.02) - px * 20,
    cityY = H * (mobile ? 0.714 : 0.597) - py * 8 + H * zoom * 0.03;
  layer(citySharp, 0.9 * (1 - zoom), cityX, cityY);
  layer(citySoft, 0.17 * zoom * (1 - verse), cityX, cityY);
  const fx = W * (mobile ? (W / H > 0.68 ? 0.858 : 0.8) : 0.889) - px * 17,
    fy = H * (mobile ? 0.548 : 0.41) - py * 15;
  const flowerSize = mobile ? W * 0.2 : Math.min(W * 0.107, H * 0.187);
  const fs = flowerSize / 1078;
  layer(flower, a, fx - 520 * fs, fy - 434 * fs, fs);
  if (a > 0.003 || verse > 0 || canvas.style.visibility !== "hidden") g.clearRect(0, 0, W, H);
  canvas.style.visibility = a > 0.003 || verse > 0 ? "visible" : "hidden";
  if (a > 0.003) coverInk(a, fx, fy);
  if (verse > 0 && p < 5.97) poetry(p, verse, departure);
  if (p > 5.18) flightScene(p, dt);
  const charge = pull
    ? abs(spring) / maxPull()
    : tap?.u !== undefined
      ? ease(110, 700, performance.now() - tap.born)
      : 0;
  if (charge > 0 && (pull || tap)?.act === current) {
    const u = pull ? pluckedX : tap.u;
    const x = current === 0 ? mouthX + coverWidth * u : threadStart + (W - threadStart) * u;
    const y = current === 0 ? mouthY + wavePoints[Math.round(u * (wavePoints.length - 1))] : lineY(x);
    g.save();
    g.fillStyle = "#c29b40";
    g.shadowColor = "#c29b40";
    g.shadowBlur = 14 * charge;
    g.beginPath();
    g.arc(x, y, 3 + charge * 5, 0, 2 * PI);
    g.fill();
    g.restore();
  }
  if (echoes.length) drawEchoes();
}
const rng = randomStream(48);
const flecks = Array.from({ length: 530 }, () => [rng(), rng() * 2 - 1, rng(), rng()]);
function stroke(color, width, alpha = 1) {
  g.save();
  g.globalAlpha *= alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = g.lineCap = "round";
  g.stroke();
  g.restore();
}
function swallow(x, y, size, angle, flap = 1, color = red, ctx = g) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size / 50, size / 50);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-2, 1);
  ctx.quadraticCurveTo(-3, -16 * flap, -28, -22 * flap);
  ctx.quadraticCurveTo(-19, -18 * flap, -16, -7 * flap);
  ctx.lineTo(-16, -9 * flap);
  ctx.quadraticCurveTo(-13, -1, -5, 4);
  ctx.lineTo(-9, 16);
  ctx.lineTo(0, 10);
  ctx.lineTo(7, 16);
  ctx.lineTo(5, 3);
  ctx.bezierCurveTo(22, -5 * flap, 15, -14 * flap, 28, -24 * flap);
  ctx.quadraticCurveTo(8, -18 * flap, 3, -4);
  ctx.lineTo(4, -9);
  ctx.quadraticCurveTo(-1, -10, -2, 1);
  ctx.fill();
  ctx.restore();
}
const wavePoints = new Float32Array(361);
const flight = [
  [-0.109, 0.21, 0.65, 0.92],
  [-0.088, 0.173, 0.35, 0.33],
  [-0.056, 0.139, 0.96, 0.53],
  [-0.045, 0.085, 0.38, 0.9],
  [-0.092, 0.236, 0.19, 1.1],
  [-0.012, 0.118, 0.24, 0.14],
  [0.006, -0.08, 0.46, 0.58],
  [-0.014, -0.122, 0.27, 0.25],
  [0.032, -0.147, 0.62, 0.65],
  [-0.005, -0.192, 1.26, 0.24],
  [0.048, -0.247, 0.74, 0.98],
  [0.01, -0.274, 0.29, 0.45],
];
function coverInk(alpha, fx, fy) {
  g.save();
  g.globalAlpha = alpha;
  const x = mouthX,
    y = mouthY,
    len = fx - x;
  const height = Math.min(
    W * 0.15,
    H * (mobile ? 0.081 : 0.087),
    Math.max(H * 0.044, (y - coverBottom - 13) * 0.83),
  );
  const pen = clamp(W / 595, 1.55, 3.8);
  const amplitude = (u) => exp(-(((u - 0.48) / 0.119) ** 2));
  coverWidth = len * 0.75;
  const offset = (u) => spring * exp(-(((u - pluckedX * 0.75) / 0.13) ** 2)) * ease(0, 0.05, u);
  const wave = (u) => {
    const ph = (u - 0.478) * (mobile ? 112 : 149) + sin(time * 1.6) * 0.22;
    const amp = amplitude(u);
    return (
      height *
        (sin(u * 29 + sin(time) * 0.45) * 0.078 +
          sin(u * 13) * 0.045 -
          amp *
            cos(ph) *
            (0.76 + 0.26 * cos(ph * 0.59) + 0.12 * sin(ph * 1.7 + time)) *
            (1 + 0.07 * sin(time * 3))) *
        ease(0, 0.07, u) +
      offset(u)
    );
  };
  const n = wavePoints.length - 1;
  const points = wavePoints;
  for (let i = 0; i <= n; i++) points[i] = wave((i * 0.75) / n);
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.moveTo(x - 3, y);
    for (let i = 1; i <= n; i++) {
      const u = (i * 0.75) / n,
        noise = k === 0 ? 0.34 * sin(245 * u) : k * 0.57 * sin(u * 90 + k + time) + k * amplitude(u) * 2;
      g.lineTo(x + len * u + noise, y + points[i] * (1 - 0.026 * k) + noise);
    }
    const tx = x + len * 0.75;
    g.bezierCurveTo(
      tx + len * 0.11,
      y - height * 0.1 + k * 4,
      fx + len * 0.063 - k * 5,
      fy + height * 0.84 + k * 7,
      fx,
      fy,
    );
    stroke(k === 3 ? "#7b1510" : red, pen * [1, 0.45, 0.26, 0.23][k], [1, 0.77, 0.53, 0.6][k]);
  }
  g.beginPath();
  g.moveTo(x + len * 0.63, y + wave(0.63));
  g.bezierCurveTo(x + len * 0.87, y + height * 0.42, fx - len * 0.08, fy + height * 0.66, fx, fy);
  stroke(red, pen * 0.48, 0.86);
  for (const [u, v, r, t] of flecks) {
    let xx, yy;
    if (r < 0.48) {
      const j = Math.floor((u * 0.71 + 0.24) * n);
      xx = x + (len * j * 0.75) / n + v * 7;
      yy = y + points[j] + (t - 0.5) * height * (0.18 + amplitude((j * 0.75) / n) * 0.64);
    } else {
      xx = fx + W * (mobile ? 0.24 : 0.12) * ((-1 + u) * 0.88 + v * 0.34);
      yy = fy + H * (mobile ? 0.18 : 0.26) * (1.08 - u) + H * v * 0.061;
    }
    g.fillStyle = t > 0.65 ? "#ad7f37a6" : "#9f111194";
    g.fillRect(xx, yy, 0.35 + pen * r * r * 0.76, 0.5 + pen * r * r);
  }
  flight.forEach(([dx, dy, z, turn], i) => {
    const flap = 1 + 0.1 * sin(time * 1.7 + i);
    if (mobile && i > 5 && fy + H * dy * 0.46 < coverBottom + 14 && dx < 0.03) return;
    if (mobile && i === 0) return;
    swallow(
      fx + W * dx * (mobile ? 1.64 : 1) + sin(time * 0.61 + i) * 1.8,
      fy + H * dy * (mobile ? 0.46 : 1) + cos(time + i) * 2,
      Math.min(W * (mobile ? 0.049 : 0.025), H * 0.045) * z,
      turn,
      flap,
      i % 3 ? "#a11516" : "#801619",
    );
  });
  g.restore();
}
function lineY(x, flexible = true) {
  const u = (x - threadStart) / (W - threadStart);
  const a = H * (mobile ? 0.023 : 0.048);
  const phase = (x / W) * 6.3 + travel * 2.35 + time * 0.52;
  const vibration = flexible ? spring * exp(-(((u - pluckedX) / 0.15) ** 2)) : 0;
  return threadY + (a * (sin(phase) + 0.17 * sin(phase * 2.17)) + vibration) * ease(0, 0.14, u);
}
function drawEchoes() {
  const now = performance.now();
  for (let i = echoes.length - 1; i >= 0; i--) {
    const e = echoes[i],
      life = (now - e.born) / 1500;
    if (life >= 1 || e.act !== current) {
      echoes.splice(i, 1);
      continue;
    }
    const start = current === 0 ? mouthX : threadStart;
    const x = clamp(start + e.x * (current === 0 ? coverWidth : W - start), 0.13 * W, 0.87 * W);
    const y = current === 0 ? mouthY : lineY(x);
    const offset = reduced ? 0 : cos(life * 42) * exp(-life * 4) * 10;
    g.save();
    g.font = "italic " + clamp(0.035 * W, 22, 52) + "px Cormorant, Georgia";
    g.textAlign = "center";
    g.globalAlpha = (1 - ease(0.45, 1, life)) * 0.96;
    g.fillStyle = red;
    g.translate(x + offset, y + (current === 2 ? 1 : e.side) * (H * 0.08 + life * H * 0.058 + offset));
    g.rotate(offset * 0.012);
    g.fillText(e.word, 0, 0, W * 0.24);
    g.restore();
  }
}

function poetry(p, amount, departure) {
  const f = clamp((p - marks[2]) * 2, 0, poems.length - 1);
  const i = Math.round(f);
  if (i !== phrase) {
    phrase = i;
    const poem = poems[i];
    $("#poet").textContent = poem.author;
    $("#work").textContent = poem.work;
    $("#quotation").textContent = poem.translation ? poem.translation + ". " + poem.text : poem.text;
    stops.forEach((s, j) =>
      i === j ? s.setAttribute("aria-current", "step") : s.removeAttribute("aria-current"),
    );
    if (current === 2) sound.touch(3 + i);
  }
  threadStart = mouthX;
  threadY = mouthY;
  travel = f;
  const zoom = ease(4.53, 5.34, p);
  const lift = ease(5.24, 5.92, p);
  const maxWidth = W * (mobile ? 0.81 : lerp(0.66, 0.83, departure));
  const mid = lerp(W * (mobile ? 0.56 : 0.573), W * 0.5, departure);
  const positions = [];
  let focus;
  for (let j = Math.floor(f); j <= Math.ceil(f); j++) {
    const poem = poems[j];
    let size = Math.min(mobile ? W * 0.078 : W * 0.063, H * 0.094);
    g.font = "italic " + size + "px Cormorant, Georgia";
    let rows = [poem.text];
    if (mobile && g.measureText(poem.text).width > maxWidth) {
      const words = poem.text.split(" ");
      let at = 1,
        min = Infinity;
      for (let k = 1; k < words.length; k++) {
        const d = abs(
          g.measureText(words.slice(0, k).join(" ")).width - g.measureText(words.slice(k).join(" ")).width,
        );
        if (d < min) {
          min = d;
          at = k;
        }
      }
      rows = [words.slice(0, at).join(" "), words.slice(at).join(" ")];
    }
    const widest = Math.max(...rows.map((row) => g.measureText(row).width));
    size *= Math.min(1, maxWidth / widest);
    const font = "italic " + size + "px Cormorant, Georgia";
    g.font = font;
    const distance = j - f;
    const dx = Math.sign(distance) * ease(0.18, 0.82, abs(distance)) * W;
    rows.forEach((row, k) => {
      let x = mid - g.measureText(row).width / 2 + dx;
      for (const token of row.split(" ")) {
        const width = g.measureText(token).width;
        const center = x + width / 2;

        const angle = clamp(Math.atan2(lineY(center + 3) - lineY(center - 3), 6), -0.29, 0.29);
        const y = lineY(center) - size * (0.76 + 1.15 * (rows.length - 1 - k));
        const word = {
          x: center,
          y,
          angle,
          font,
          width,
          size,
          token,
          key: poem.key === token,
          alpha: 1 - ease(0.42, 0.85, abs(distance)),
        };
        if (j === poems.length - 1 && word.key) focus = word;
        positions.push(word);
        x += width + g.measureText(" ").width;
      }
    });
  }
  g.save();
  if (zoom && focus) {
    const scale = lerp(1, Math.min((W * 0.78) / focus.width, (H * 0.62) / focus.size), zoom);
    g.translate(lerp(focus.x, W * 0.5, zoom), lerp(focus.y, H * 0.5, zoom));
    g.rotate(-focus.angle * zoom);
    g.scale(scale, scale);
    g.translate(-focus.x, -focus.y);
  }
  // Three fine strands share the same displacement and vanishing point.
  const length = (W - threadStart) * (mobile ? 1 : 0.927) * amount;
  verseWidth = length;
  g.globalAlpha = amount * (1 - ease(5.07, 5.59, p));
  for (let j = 0; j < 3; j++) {
    g.beginPath();
    for (let k = 0; k <= 330; k++) {
      const u = k / 330,
        x = threadStart + length * u;
      g.lineTo(x, lineY(x) + j * 2.3 * sin((x / W) * 16 + travel * 4 + time) * sin(PI * u));
    }
    stroke(j === 2 ? gold : red, j ? 0.85 : 2, j ? 0.65 : 1);
  }
  for (const [u, v, r, t] of flecks) {
    const x = threadStart + length * u;
    const weight = Math.pow(sin(u * 8 + travel * 2), 6);
    g.fillStyle = t > 0.4 ? "#b3191977" : "#b3872fa0";
    const radius = r * 1.35 * (1 - zoom * 0.7);
    g.beginPath();
    g.arc(x, lineY(x) + v * r * weight * H * 0.089, radius, 0, PI * 2);
    g.fill();
  }
  g.textAlign = "center";
  for (const w of positions) {
    g.save();
    g.translate(w.x, w.y);
    g.rotate(w.angle);
    g.globalAlpha =
      w.alpha *
      ease(0.62, 1, amount) *
      (w === focus ? 1 - ease(0, 0.77, lift) : 1 - ease(0.05, 0.56, zoom));
    g.font = w.font;
    g.fillStyle = w.key ? red : black;
    g.fillText(w.token, 0, w.size * 0.3);
    g.restore();
  }
  g.restore();
}
function frame(now) {
  raf = 0;
  if (document.hidden) return;
  const elapsed = now - prev;
  const dt = Math.min(elapsed / 16.667, 2);
  prev = now;
  if (!reduced) time += dt / 60;
  // Catch up quickly on long moves, with a gentler ease on small scroll steps.
  const gap = abs(target - progress);
  const settleTime = lerp(touchScreen.matches ? 38 : 65, 26, ease(0.12, 1.65, gap));
  const cameraDelta = Math.min(elapsed, 90);
  progress = lerp(progress, target, reduced ? 1 : 1 - exp(-cameraDelta / settleTime));
  if (abs(target - progress) < 0.0008) progress = target;
  if (target > marks[4] - 0.01) {
    updateAct(4);
    document.body.classList.remove("custom", "light");
    return;
  }
  px = lerp(px, mx, 1 - 0.91 ** dt);
  py = lerp(py, my, 1 - 0.91 ** dt);
  boost *= 0.962 ** dt;
  const desired = clamp(
    (reduced ? 0 : 0.19 + 0.14 * sin(time * 2.7) + 0.043 * sin(time * 13)) + (hot ? 0.61 : boost * 0.69),
  );
  // Subdivide slow frames so a dropped frame doesn't kick the spring or jaw.
  const steps = Math.max(1, Math.ceil(dt * 2));
  const step = dt / steps;
  for (let i = 0; i < steps; i++) {
    velocity = (velocity + (desired - opening) * 0.061 * step) * 0.77 ** step;
    opening += velocity * step;
    if (!grabbing) {
      speed = (speed - spring * 0.085 * step) * 0.89 ** step;
      spring += speed * step;
    }
  }
  film(progress, dt);
  if (
    !reduced ||
    boost > 0.01 ||
    (tap?.u !== undefined && now - tap.born < 750) ||
    echoes.length > 0 ||
    abs(spring) + abs(speed) > 0.05 ||
    abs(desired - opening) > 0.002 ||
    target !== progress
  )
    raf = requestAnimationFrame(frame);
}

// Model space: x points to the beak, y down, z toward the viewer.
// Each feather follows the shoulder, elbow and wrist through a perspective camera.
let wingBeat = 0;
function swallow3D(cx, cy, scale, pitch, yaw, roll, beat, spread) {
  const ca = cos(pitch),
    sa = sin(pitch),
    cb = cos(yaw),
    sb = sin(yaw),
    cc = cos(roll),
    sc = sin(roll);
  function project(x, y, z) {
    const ry = y * cc + z * sc,
      rz = -y * sc + z * cc;
    const rx = x * cb + rz * sb,
      depth = -x * sb + rz * cb;
    const k = (scale * 7) / (7 - depth);
    return { x: cx + (rx * ca - ry * sa) * k, y: cy + (rx * sa + ry * ca) * k, z: depth, k };
  }
  function path(points) {
    g.beginPath();
    for (const v of points) g.lineTo(v.x, v.y);
    g.closePath();
  }
  function facet(points, fill, edge = fill, width = 0.52) {
    path(points);
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = width;
    g.strokeStyle = edge;
    g.stroke();
  }
  function shade(a, b, from, to) {
    const grad = g.createLinearGradient(a.x, a.y, b.x, b.y);
    grad.addColorStop(0, from);
    grad.addColorStop(1, to);
    return grad;
  }
  function quill(a, b, c, alpha) {
    g.globalAlpha *= alpha;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.quadraticCurveTo(b.x, b.y, c.x, c.y);
    stroke("#ffe39a", clamp(scale * 0.007, 0.4, 1.3));
    g.globalAlpha /= alpha;
  }
  function wing(side) {
    const shoulder = -0.075 - 0.545 * sin(beat) - 0.21 * (1 - spread);
    const wrist = shoulder - 0.39 * cos(beat) + 0.09;
    const point = (u, x, camber = 0) => {
      const inner = Math.min(1, u / 0.43) * 1.06,
        outer = Math.max(0, (u - 0.43) / 0.57) * 1.56;
      const span = inner * cos(shoulder) + outer * cos(wrist);
      const h = inner * sin(shoulder) + outer * sin(wrist);
      const sweep = 0.39 * sin(u * PI) - u * u * 1.17;
      return project(
        x + sweep - (1 - spread) * u * 0.8,
        -0.06 + h * spread + camber,
        side * (0.13 + span * spread),
      );
    };
    const curve = (u, v) =>
      point(u, lerp(0.33, -0.74, v) * Math.pow(1 - u, 0.55) - 0.3 * u * u, -0.13 * sin(v * PI) * (1 - u));
    const facets = [];
    for (let i = 0; i < 12; i++) {
      const u = i / 12,
        v = (i + 1) / 12;
      const pts = [curve(u, 0), curve(v, 0), curve(v, 1), curve(u, 1)];
      facets.push({ pts, light: i / 12 });
    }
    for (const { pts, light } of facets) {
      facet(pts, shade(pts[0], pts[3], side > 0 ? "#d82a21" : "#af1c17", "#51090c"), "#861410");
    }
    // Long primaries, then two partially overlapping rows of coverts.
    for (let row = 0; row < 3; row++) {
      const count = [15, 13, 11][row];
      for (let j = 0; j < count; j++) {
        const f = j / (count - 1),
          u = 0.035 + f * (0.65 - row * 0.038);
        const v = lerp(0.07 + row * 0.007, 1 - row * 0.116, Math.pow(f, 1.13));
        const root = 0.22 - 0.07 * f;
        const tip = lerp(-0.83 - 0.17 * sin(f * PI) + 0.49 * Math.pow(f, 3), -0.15, row * 0.36);
        const start = point(u, root, -0.05);
        const end = point(v, tip, -0.015);
        const right = point(lerp(u, v, 0.64) + 0.054, lerp(root, tip, 0.64) + 0.069, -0.11);
        const left = point(lerp(u, v, 0.68) - 0.078, lerp(root, tip, 0.68) - 0.078, -0.076);
        const warm = (j + row * 5) % 11 === 3 && row !== 1;
        const base = warm ? "#f0c769" : row === 2 ? "#e34226" : side === 1 ? "#bc1e18" : "#991216";
        const edge = warm ? "#97601e" : row === 2 ? "#a00d12" : row === 1 ? "#710b12" : "#440912";
        g.beginPath();
        g.moveTo(start.x, start.y);
        g.quadraticCurveTo(right.x, right.y, end.x, end.y);
        g.quadraticCurveTo(left.x, left.y, start.x, start.y);
        g.fillStyle = shade(start, end, base, edge);
        g.fill();
        g.strokeStyle = "#6d151372";
        g.lineWidth = 0.55;
        g.stroke();
        if (j % 3 === 0 || warm) quill(start, right, end, warm ? 0.9 : 0.38);
      }
    }
    for (let j = 0; j < 12; j++) {
      const a = j / 12,
        b = (j + 1) / 12;
      quill(curve(a, 0), curve((a + b) / 2, 0), curve(b, 0), 0.88);
    }
  }
  function tail() {
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const a = project(-0.57, 0.02, side * (t * 0.15));
        const b = project(
          -1.32 - 0.78 * t ** 3,
          0.15 + 0.17 * t,
          side * (0.05 + t * (0.54 + 0.09 * cos(beat))),
        );
        const c = project(-1.28, 0.2, side * (t * 0.45 - 0.1));
        const d = project(-1.16, 0.11, side * (t * 0.38 + 0.13));
        facet([a, c, b, d], shade(a, b, "#ce2b19", "#4e0912"), "#7b1510");
        if (i === 4) quill(a, d, b, 0.88);
      }
  }
  function body() {
    // Cross-sections of a tapered abdomen, breast and head. Camera-space
    // normals give each face its own luminance as the swallow banks.
    const rings = [
      [-1.02, 0.105, 0.052],
      [-0.72, 0.05, 0.123],
      [-0.33, 0.012, 0.22],
      [0.07, 0, 0.285],
      [0.35, -0.018, 0.265],
      [0.52, -0.092, 0.208],
      [0.68, -0.123, 0.222],
      [0.8, -0.119, 0.185],
      [0.91, -0.085, 0.087],
      [0.935, -0.078, 0.04],
    ];
    const count = 20;
    const mesh = rings.map(([x, y, r]) =>
      Array.from({ length: count }, (_, i) => {
        const a = (i * PI * 2) / count;
        return project(x, y + r * cos(a), r * sin(a) * 0.95);
      }),
    );
    const cells = [];
    for (let j = 1; j < mesh.length; j++)
      for (let i = 0; i < count; i++) {
        const k = (i + 1) % count;
        const pts = [mesh[j - 1][i], mesh[j][i], mesh[j][k], mesh[j - 1][k]];
        const [a, b, , c] = pts;
        const ux = (b.x - a.x) / scale,
          uy = (b.y - a.y) / scale,
          uz = b.z - a.z;
        const vx = (c.x - a.x) / scale,
          vy = (c.y - a.y) / scale,
          vz = c.z - a.z;
        const nx = uy * vz - uz * vy,
          ny = uz * vx - ux * vz,
          nz = ux * vy - uy * vx;
        if (nz > 0) continue;
        const lit = clamp((0.24 * nx + 0.83 * ny - 0.47 * nz) / Math.max(0.00001, hypot(nx, ny, nz)));
        const belly = cos(((i + 0.5) * PI * 2) / count) > 0.58 && j > 2 && j < 7;
        const hue = belly ? 39 : 3;
        const brightness = (belly ? 30 : 19) + lit * (belly ? 47 : 33) + (j === 6 ? 4 : 0);
        cells.push({ pts, depth: a.z + b.z + c.z, color: "hsl(" + hue + ",76%," + brightness + "%)" });
      }
    cells.sort((a, b) => a.depth - b.depth);
    for (const cell of cells) facet(cell.pts, cell.color, cell.color, 0.9);
    const tip = project(1.156, 0.027, 0),
      lip = project(0.864, -0.14, 0.083),
      base = project(0.865, -0.022, 0.082);
    const split = project(0.91, -0.078, 0.113);
    facet([tip, lip, split], "#dfaf49", "#995517");
    facet([tip, base, split], "#65200d");
    const eye = project(0.737, -0.291, 0.104);
    for (const [rr, color] of [
      [0.06, "#d7ad52"],
      [0.047, "#200b09"],
      [0.016, "#fff6ca"],
    ]) {
      g.beginPath();
      g.arc(
        eye.x + (rr < 0.02 ? 0.013 * scale : 0),
        eye.y - (rr < 0.02 ? 0.016 * scale : 0),
        eye.k * rr,
        0,
        PI * 2,
      );
      g.fillStyle = color;
      g.fill();
    }
    for (let i = 0; i < 4; i++)
      quill(
        project(0.58, -0.235 + i * 0.025, 0.155),
        project(0.45, -0.17 + i * 0.036, 0.22),
        project(0.22, -0.105 + i * 0.019, 0.255),
        0.7,
      );
  }
  g.save();
  g.lineJoin = "round";
  wing(-1);
  tail();
  body();
  wing(1);
  g.restore();
}

// Sample the actual calligraphy once, then draw the grains toward the wing roots.
let letters = [];
function sampleWord() {
  const stamp = document.createElement("canvas");
  stamp.width = 530;
  stamp.height = 260;
  const c = stamp.getContext("2d", { willReadFrequently: true });
  c.font = "italic 218px Cormorant, Georgia";
  c.textAlign = "center";
  c.fillText("voce", 265, 195);
  const pixels = c.getImageData(0, 0, 530, 260).data,
    r = randomStream(753);
  letters = [];
  for (let y = 0; y < 260; y += 4)
    for (let x = 0; x < 530; x += 4) {
      if (pixels[(y * 530 + x) * 4 + 3] > 100)
        letters.push([(x - 265) / 218, (y - 130) / 218, r(), r(), r()]);
    }
}
function birth(p) {
  const u = ease(5.24, 5.92, p);
  if (u <= 0 || u >= 1) return;
  g.font = "italic 100px Cormorant, Georgia";
  const em = Math.min((W * 0.78) / (g.measureText("voce").width / 100), H * 0.62);
  g.save();
  for (const [x, y, a, b, c] of letters) {
    const t = ease(0.03 * a, 0.68 + 0.31 * b, u);
    const h = sin(PI * t);
    const xx = lerp(x, (b - 0.5) * 0.51, t) + h * (a - 0.5) * 0.48;
    const yy = lerp(y, (b - 0.5) * 0.29, t) + h * (c - 0.6) * 0.92;
    g.fillStyle = a > 0.76 ? gold : red;
    g.globalAlpha = clamp(h * 1.75);
    g.beginPath();
    g.arc(W * 0.5 + xx * em, H * 0.5 + yy * em, em * (0.002 + a * 0.006), 0, 2 * PI);
    g.fill();
  }
  g.restore();
}
// Take small, feathered cutouts from the supplied street plate. No remote
// textures or image readback are needed, including under file://.
const pedestrians = [];
function prepareStreet() {
  const crops = [
    [
      515,
      502,
      102,
      222,
      "M558 536 Q544 501 570 505 Q592 504 580 536 L601 549 613 618 599 625 604 682 594 684 589 724 573 724 570 682 562 724 547 724 543 681 526 678 536 616 517 618 533 551 Z",
    ],
    [
      1490,
      515,
      135,
      209,
      "M1535 551 Q1507 510 1546 519 Q1563 529 1554 550 L1582 562 1594 606 1618 646 1599 659 1587 654 1573 724 1552 724 1549 670 1524 724 1504 724 1519 626 1494 615 1522 593 Z",
    ],
    [
      1648,
      537,
      97,
      187,
      "M1665 570 Q1664 535 1686 542 L1702 567 1715 584 1740 680 1703 691 1699 724 1678 724 1680 692 1659 696 1664 620 1651 615 Z",
    ],
    [
      1234,
      531,
      117,
      193,
      "M1263 554 Q1263 532 1280 535 Q1297 539 1291 564 L1315 577 1344 659 1319 671 1310 724 1295 724 1295 668 1265 724 1246 724 1265 642 1238 623 1266 610 1281 573 1263 573 Z",
    ],
  ];
  for (const [x, y, w, h, outline] of crops) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.translate(-x, -y);
    ctx.filter = "blur(1.7px)";
    ctx.fill(new Path2D(outline));
    ctx.globalCompositeOperation = "source-in";
    ctx.filter = "grayscale(.8) contrast(1.1) brightness(.77) blur(1px)";
    ctx.drawImage(city, 0, 0);
    pedestrians.push(c);
  }
}
if (city.naturalWidth) prepareStreet();
else city.addEventListener("load", prepareStreet, { once: true });

function passers(depth, pan, alpha, ground) {
  if (!pedestrians.length || alpha <= 0) return;
  const count = depth ? (mobile ? 2 : 3) : mobile ? 5 : 12;
  for (let i = 0; i < count; i++) {
    const image = pedestrians[(i * 3 + depth) % 4];
    const stride = time * (depth ? 5.1 : 5.7) + i * 13;
    const dir = i % 3 === 0 ? 1 : -1;
    const h = H * (depth ? 0.54 + 0.09 * sin(i * 7) : 0.21 + 0.06 * cos(i * 13.8));
    const w = (h * image.width) / image.height;
    const range = W + w * 1.6;
    const offset = i / count + 0.13 + time * dir * (depth ? 0.094 : 0.037) - pan * (depth ? 1.54 : 0.62);
    const x = (offset - Math.floor(offset)) * range - w * 0.8;
    const walk = sin(stride);
    const foot = ground + (depth ? 0.105 : 0.008) * H;
    g.save();
    g.translate(x, foot - h + abs(walk) * h * 0.014);
    g.scale(dir, 1);
    g.rotate(0.015 * walk);
    g.globalAlpha = alpha * (depth ? 0.92 : 0.78);
    // Split at the coat hem. Feet swing in opposition underneath.
    const hem = image.height * 0.755;
    for (const side of [-1, 1]) {
      g.save();
      g.translate(0, h * 0.755);
      g.transform(1, 0, side * walk * 0.28, 1, 0, 0);
      g.drawImage(
        image,
        side < 0 ? 0 : image.width / 2,
        hem,
        image.width / 2,
        image.height - hem,
        side < 0 ? -w / 2 : 0,
        0,
        w / 2,
        h * 0.25,
      );
      g.restore();
    }
    g.drawImage(image, 0, 0, image.width, hem, -w / 2, 0, w, h * 0.756);
    g.restore();
  }
}
function flightScene(p, dt) {
  const descend = ease(5.96, 7.23, p),
    rise = ease(7.46, 8.64, p),
    town = descend * (1 - rise);
  const pan = ease(5.87, 8.47, p),
    entry = ease(5.36, 6.12, p);
  const roadAlpha = entry * (1 - ease(8.06, 8.9, p));
  const roadHeight = H * (0.31 + 0.93 * town),
    roadWidth = Math.max(W * 1.16, roadHeight * 2.35);
  const ground = H + H * (1 - entry) * 0.2;
  const roadLeft = (W - roadWidth) * (0.36 + 0.24 * pan + (mobile ? 0.186 * town : 0)) + px * W * 0.018;
  if (roadAlpha > 0) {
    g.save();
    g.globalAlpha = roadAlpha * (0.71 + 0.28 * descend);
    g.drawImage(citySharp, roadLeft, ground - roadHeight, roadWidth, roadHeight);
    g.restore();
    passers(0, pan, town, ground);
  }
  birth(p);
  const born = ease(5.29, 5.91, p);
  if (p < 8.76 && born > 0) {
    const phase = reduced ? 0 : time * 5.8 + p * 3.1 + wingBeat * 1.24;
    wingBeat *= 0.93 ** dt;
    const cx = W * (0.5 + born * (0.056 + 0.04 * sin(pan * PI * 2) + rise * 0.2 + 0.032 * px));
    const cy = H * (0.5 + born * (0.042 + 0.117 * descend - 0.81 * rise + 0.036 * py + 0.013 * sin(phase)));
    const size = Math.min(W * 0.146, H * 0.127) * (0.09 + 0.91 * born) * (1 - 0.37 * descend - 0.52 * rise);
    const bank = 0.81 + 0.18 * sin(pan * PI * 2.5) + 0.17 * px;
    const yaw = -0.47 - 0.22 * pan + 0.16 * sin(pan * PI * 3);
    const pitch = -0.17 + 0.54 * sin(descend * PI) - 0.82 * rise + 0.05 * cos(phase) + 0.15 * py;
    g.save();
    g.globalAlpha = born;
    swallow3D(cx, cy, size, pitch, yaw, bank, phase, born);
    g.restore();
  }
  passers(1, pan, town, ground);
}

setMotion(reduced);
resize();
document.fonts.ready.then(() => {
  sampleWord();
  resize();
});
