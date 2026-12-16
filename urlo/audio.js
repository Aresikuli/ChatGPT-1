// The audio clock drives synthesis and the postcard. Only a user gesture can turn sound on.
const sound = (() => {
  const toggle = document.querySelector("#sound");
  const listen = document.querySelector("#listen");
  const status = document.querySelector("#status");
  const scale = [146.83, 196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.26];
  const melody = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];
  let ctx,
    bus,
    air,
    enabled = false,
    last = 0,
    reading = null,
    revision = 0,
    pending = false;

  function ambient() {
    bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(ctx.destination);
    air = ctx.createGain();
    air.gain.value = 0.028;
    air.connect(bus);
    for (const hz of [73.42, 110, 146.83, 147.13, 220.2]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = hz;
      osc.connect(air);
      osc.start();
    }
    const lfo = ctx.createOscillator(),
      swell = ctx.createGain();
    lfo.frequency.value = 0.105;
    swell.gain.value = 0.012;
    lfo.connect(swell).connect(air.gain);
    lfo.start();
  }

  function display(on) {
    enabled = on;
    toggle.setAttribute("aria-pressed", String(on));
    toggle.setAttribute("aria-label", on ? "Disattiva il suono" : "Attiva il suono");
    toggle.querySelector("b").textContent = on ? "on" : "off";
    if (bus) bus.gain.setTargetAtTime(on ? 0.54 : 0, ctx.currentTime, 0.018);
  }
  async function start() {
    const token = ++revision;
    pending = true;
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!ctx) ctx = new Context();
      await ctx.resume();
      if (token !== revision) return false;
      if (ctx.state !== "running") throw new Error(ctx.state);
      if (!bus) ambient();
      display(true);
      if (status.dataset.audioError) {
        status.textContent = "";
        delete status.dataset.audioError;
      }
      return true;
    } catch {
      if (token === revision) {
        display(false);
        stop();
        status.dataset.audioError = "true";
        status.textContent = "Audio non disponibile. Controlla i permessi del browser e riprova.";
      }
      return false;
    } finally {
      if (token === revision) pending = false;
    }
  }

  function voice(hz, t, length, level, destination, group) {
    const env = ctx.createGain(),
      filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(hz * 2.15, t);
    filter.frequency.exponentialRampToValueAtTime(hz * 5, t + 0.028);
    filter.frequency.exponentialRampToValueAtTime(hz * 0.9, t + length);
    filter.Q.value = 0.63;
    filter.connect(env).connect(destination);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(level, t + 0.022);
    env.gain.exponentialRampToValueAtTime(level * 0.49, t + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    for (const [ratio, gain, type] of [
      [1, 1, "triangle"],
      [2.002, 0.31, "sine"],
    ]) {
      const osc = ctx.createOscillator(),
        mix = ctx.createGain();
      osc.type = type;
      osc.frequency.value = hz * ratio;
      mix.gain.value = gain;
      osc.connect(mix).connect(filter);
      if (group) {
        group.sources.add(osc);
        osc.onended = () => group.sources.delete(osc);
      }
      osc.start(t);
      osc.stop(t + length + 0.01);
    }
  }

  function note(index, length = 1.6, volume = 0.21, delay = 0) {
    if (!enabled || pending || reading || ctx.state !== "running") return;
    voice(scale[index % scale.length], ctx.currentTime + 0.01 + delay, length, volume, bus);
  }
  // D minor pentatonic. Keep the extra degrees for the answering notes.
  const pitches = Array.from(
    { length: 22 },
    (_, i) => 146.83 * 2 ** (Math.floor(i / 5) + [0, 3, 5, 7, 10][i % 5] / 12),
  );
  let lastStrike = -Infinity;
  async function string(position, power, activate = false) {
    if (reading || pending || (!enabled && !activate)) return;
    if ((!enabled || ctx.state !== "running") && !(await start())) return;
    const t = ctx.currentTime + 0.006;
    if (t - lastStrike < 0.045) return;
    lastStrike = t;
    const key = Math.min(15, Math.floor(position * 16));
    const out = ctx.createStereoPanner?.() || ctx.createGain();
    if (out.pan) out.pan.value = (position - 0.5) * 0.8;
    out.connect(bus);
    const hz = pitches[key];
    voice(hz, t, 0.85 + power * 1.65, 0.115 + 0.24 * power, out);
    voice(hz * 2.003, t, 0.35 + power * 0.54, 0.018 + 0.076 * power * power, out);
    if (power > 0.48) voice(hz / 2, t + 0.025, 1.9, 0.095 * power, out);
    if (power > 0.68) {
      const step = key > 10 ? -1 : 1;
      [2, 3, 5].forEach((interval, i) =>
        voice(pitches[key + step * interval], t + 0.132 * (i + 1), 1.63, (0.14 - i * 0.029) * power, out),
      );
    }
  }
  function showReading(on) {
    listen.setAttribute("aria-pressed", String(on));
    listen.querySelector("span").textContent = on ? "Interrompi" : "Ascolta i versi";
  }
  function stop() {
    const group = reading;
    if (!group) return;
    reading = null;
    if (pending) {
      ++revision;
      pending = false;
    }
    cancelAnimationFrame(group.frame);
    if (group.out) {
      const t = ctx.currentTime;
      group.out.gain.setTargetAtTime(0, t, 0.007);
      for (const src of group.sources) src.stop(t + 0.04);
      // A short fade silences both active voices and echoes without a click.
      setTimeout(() => group.out.disconnect(), 70);
      air.gain.setTargetAtTime(0.028, t, 0.12);
    }
    group.paint(null);
    showReading(false);
  }
  function off() {
    ++revision;
    pending = false;
    stop();
    display(false);
  }
  function follow(group) {
    if (group !== reading) return;
    const timestamp = ctx.getOutputTimestamp?.();
    const now =
      timestamp?.contextTime > 0 ? timestamp.contextTime : ctx.currentTime - (ctx.outputLatency || 0);
    if (now >= group.end) {
      stop();
      return;
    }
    while (group.index + 1 < group.beats.length && now >= group.beats[group.index + 1].time) group.index++;
    if (group.index >= 0) {
      const beat = group.beats[group.index];
      group.paint({
        word: beat.word,
        index: group.index,
        total: group.beats.length,
        phase: Math.min(1, (now - beat.time) / beat.duration),
      });
    }
    group.frame = requestAnimationFrame(() => follow(group));
  }
  async function play(text, paint = () => {}) {
    if (reading) {
      stop();
      return;
    }
    const words = text.match(/\S+\s*/gu);
    if (!words) return;
    const group = { paint, sources: new Set(), beats: [], index: -1 };
    reading = group;
    showReading(true);
    if (!(await start()) || reading !== group) return;
    const dry = ctx.createGain(),
      delay = ctx.createDelay(),
      echo = ctx.createGain();
    group.out = ctx.createGain();
    delay.delayTime.value = 0.185;
    echo.gain.value = 0.145;
    dry.connect(group.out);
    dry.connect(delay).connect(echo).connect(group.out);
    group.out.connect(bus);
    air.gain.setTargetAtTime(0.013, ctx.currentTime, 0.06);

    // All attacks are scheduled on the same timeline, independent of the display frame rate.
    let t = ctx.currentTime + 0.055,
      pitch = 3;
    words.forEach((s, i) => {
      const word = s.trim(),
        code = Array.from(word.toLowerCase()).reduce((v, c) => (v * 31 + c.codePointAt(0)) >>> 0, 0);
      const syllables = word.match(/[aeiouàèéìòù]+/gi)?.length || 1;
      const duration =
        0.24 + Math.min(5, syllables) * 0.079 + (/[.!?\n]/.test(s) ? 0.32 : /[,;:]/.test(s) ? 0.16 : 0);
      const step = [-2, -1, 1, 2, 3][code % 5];
      pitch = i === words.length - 1 ? 2 : Math.min(7, Math.max(0, pitch + step));
      group.beats.push({ word, time: t, duration });
      const length = (i === words.length - 1 ? 1.38 : 0.64) + duration * 0.56;
      voice(melody[pitch], t, length, 0.42, dry, group);
      if (i % 4 === 0) voice([110, 146.83, 196][(code >>> 4) % 3], t, 1.18, 0.143, dry, group);
      group.end = t + length + 0.22;
      t += duration;
    });
    follow(group);
  }

  toggle.onclick = async () => {
    if (enabled || pending) {
      off();
      return;
    }
    if (await start()) {
      note(2, 2);
      note(5, 2, 0.16, 0.17);
    }
  };
  document.addEventListener("visibilitychange", async () => {
    if (!enabled) return;
    if (document.hidden) await ctx.suspend().catch(() => {});
    else await start();
  });
  return {
    note,
    string,
    play,
    stop,
    touch(index) {
      const t = performance.now();
      if (enabled && t - last > 115 && !reading) {
        note(index, 1, 0.095);
        last = t;
      }
    },
  };
})();
