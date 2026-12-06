(() => {
  'use strict';

  // Pitches are MIDI numbers, and each duration is a quarter-note count.
  const phrase = [
    [[76, 1], [76, 1], [76, 2]],
    [[76, 1], [76, 1], [76, 2]],
    [[76, 1], [79, 1], [72, 1.5], [74, 0.5]],
    [[76, 4]],
    [[77, 1], [77, 1], [77, 1.5], [77, 0.5]],
    [[77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5]],
  ];
  const bars = [
    ...phrase, [[76, 1], [74, 1], [74, 1], [76, 1]], [[74, 2], [79, 2]],
    ...phrase, [[79, 1], [79, 1], [77, 1], [74, 1]], [[72, 4]],
  ];
  const bass = [48, 48, 48, 48, 53, 48, 50, 55, 48, 48, 48, 48, 53, 48, 55, 48];
  const score = [];
  bars.forEach((bar, index) => {
    let beat = index * 4;
    score.push({ beat, pitch: bass[index], strength: 0.24 });
    score.push({ beat: beat + 2, pitch: bass[index] + 7, strength: 0.17 });
    for (const [pitch, length] of bar) {
      score.push({ beat, pitch, strength: beat % 2 === 0 ? 0.9 : 0.77 });
      beat += length;
    }
  });
  score.sort((a, b) => a.beat - b.beat);

  function ring(context, bus, note, start) {
    const frequency = 440 * 2 ** ((note.pitch - 69) / 12);
    for (const [ratio, level, decay] of [[1, 0.105, 1.5], [2.004, 0.032, 0.64], [3.98, 0.012, 0.25]]) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.frequency.value = frequency * ratio;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level * note.strength, start + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.00001, start + decay);
      oscillator.connect(envelope);
      envelope.connect(bus);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(start + decay + 0.02);
    }
  }

  window.createHolidayMusic = () => {
    const secondsPerBeat = 60 / 96;
    const loopLength = bars.length * 4 * secondsPerBeat;
    let context, bus, scheduler;
    let requested = false;
    let disposed = false;
    let revision = 0;
    let position = 0;
    let origin = 0;

    async function synchronize() {
      const call = ++revision;
      clearInterval(scheduler);
      if (bus) {
        position = Math.max(0, context.currentTime - origin) % loopLength;
        const tail = bus;
        tail.gain.setTargetAtTime(0, context.currentTime, 0.012);
        setTimeout(() => tail.disconnect(), 70);
        bus = null;
      }
      if (!requested || document.hidden || disposed) {
        if (context && !disposed) {
          setTimeout(() => {
            if (revision === call && context.state === 'running') context.suspend().catch(() => {});
          }, 75);
        }
        return;
      }

      const AudioEngine = window.AudioContext || window.webkitAudioContext;
      if (!AudioEngine) throw new Error('当前浏览器不支持音乐播放');
      if (!context) context = new AudioEngine();
      await context.resume();
      if (revision !== call) return;
      bus = context.createGain();
      bus.connect(context.destination);
      origin = context.currentTime + 0.025 - position;
      let index = score.findIndex(note => note.beat * secondsPerBeat >= position);
      let cycle = 0;
      if (index < 0) { index = 0; cycle = 1; }

      function schedule() {
        const now = context.currentTime;
        let start = origin + cycle * loopLength + score[index].beat * secondsPerBeat;
        while (start < now + 0.15) {
          if (start >= now - 0.025) ring(context, bus, score[index], Math.max(start, now));
          if (++index === score.length) { index = 0; cycle++; }
          start = origin + cycle * loopLength + score[index].beat * secondsPerBeat;
        }
      }
      schedule();
      scheduler = setInterval(schedule, 65);
    }

    const onVisibility = () => { synchronize().catch(() => {}); };
    document.addEventListener('visibilitychange', onVisibility);
    return {
      async setPlaying(value) {
        if (disposed || (requested === Boolean(value) && (!value || bus))) return;
        requested = Boolean(value);
        await synchronize();
      },
      async destroy() {
        disposed = true;
        document.removeEventListener('visibilitychange', onVisibility);
        await synchronize();
        if (context && context.state !== 'closed') await context.close();
      },
    };
  };
})();
