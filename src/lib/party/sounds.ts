const files: Record<string, string> = {
  right: "/good-answer.mp3",
  win: "/good-answer.mp3",
  wrong: "/wrong.mp3",
  slip: "/wrong.mp3",
  spill: "/wrong.mp3",
  buzz: "/buzzer.wav",
  double: "/fm-answer-reveal.mp3",
  motherlode: "/fm-answer-reveal.mp3",
  lock: "/fm-answer-reveal.mp3",
};

let context: AudioContext | undefined;

function ticks(count: number, seconds: number, curve: number, pitch: (step: number) => number) {
  context ??= new AudioContext();
  // A suspended context would play everything late, so this spin stays silent and the next one is heard.
  if (context.state !== "running") return void context.resume().catch(() => {});
  for (let i = 0; i < count; i++) {
    const at = context.currentTime + seconds * (i / count) ** curve;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = "triangle";
    tone.frequency.value = pitch(i / count);
    volume.gain.setValueAtTime(0.18, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
    tone.connect(volume).connect(context.destination);
    tone.start(at);
    tone.stop(at + 0.06);
  }
}

/** `rolling` is how long the price takes to count up, in milliseconds. */
export function playMoment(name: string, rolling: number) {
  if (name === "spin") ticks(34, 2.9, 2.2, () => 900);
  else if (name === "roll") ticks(Math.round(rolling / 65), rolling / 1000, 1, (step) => 400 + step * rolling * 0.5);
  // Browsers block audio until the window has been clicked once.
  else if (files[name]) new Audio(files[name]).play().catch(() => {});
}
