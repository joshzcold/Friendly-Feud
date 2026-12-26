import { reducedMotion } from "@/lib/party/useMoment";
import { PartyState } from "@/types/party";
import { useEffect, useRef } from "react";
import css from "./fx.module.css";

type Shape = "confetti" | "coin" | "gem" | "star" | "dust";
type Pattern = "burst" | "cannons" | "rain" | "puff";

export interface Burst {
  /** A new id starts a new burst. */
  id: number;
  shape: Shape;
  pattern: Pattern;
  count: number;
}

interface Particle {
  shape: Shape;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  turn: number;
  spin: number;
  age: number;
  life: number;
}

const COLORS: Record<Shape, string[]> = {
  confetti: ["#ef4444", "#fbbf24", "#22c55e", "#3b82f6", "#ec4899", "#a855f7"],
  coin: ["#fbbf24", "#f59e0b"],
  gem: ["#22c55e", "#3b82f6", "#ef4444", "#fbbf24", "#a855f7"],
  star: ["#fde047", "#fef9c3", "#c4b5fd"],
  dust: ["#a8a29e", "#78716c", "#d6d3d1"],
};

export const shapeFor = (state: PartyState): Shape => {
  if (state.game === "quarry") return "gem";
  if (state.game === "price") return state.view.cards ? "star" : "coin";
  return "star";
};

const between = (low: number, high: number) => low + Math.random() * (high - low);

function launch({ shape, pattern, count }: Burst, width: number, height: number): Particle[] {
  const unit = Math.min(width, height);
  return Array.from({ length: count }, (_, i) => {
    const color = COLORS[shape][i % COLORS[shape].length];
    const common = { shape, color, turn: between(0, 6), spin: between(-6, 6), age: 0, life: between(1.6, 2.8) };
    const size = unit * between(0.012, 0.026);
    if (pattern === "rain") {
      const x = between(0, width);
      return { ...common, size, x, y: between(-0.7, 0) * height, vx: 0, vy: between(0.2, 0.5) * height, life: 3 };
    }
    if (pattern === "cannons") {
      const left = i % 2 === 0;
      const vx = between(0.15, 0.6) * width * (left ? 1 : -1);
      return { ...common, size, x: left ? 0 : width, y: height * 0.9, vx, vy: -between(0.7, 1.4) * height };
    }
    const angle = between(0, Math.PI * 2);
    const speed = unit * between(0.2, pattern === "puff" ? 0.45 : 0.9);
    return {
      ...common,
      size: pattern === "puff" ? size * 1.8 : size,
      life: pattern === "puff" ? between(0.5, 1) : common.life,
      x: width / 2,
      y: height * 0.4,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - unit * 0.3,
    };
  });
}

function draw(ctx: CanvasRenderingContext2D, p: Particle) {
  const s = p.size;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalAlpha = Math.min(1, (p.life - p.age) * 2);
  ctx.fillStyle = p.color;
  ctx.strokeStyle = "rgb(0 0 0 / 0.55)";
  ctx.lineWidth = Math.max(1, s * 0.12);
  if (p.shape === "coin") ctx.scale(Math.cos(p.turn), 1);
  // Gems only rock from side to side, since a tumbling one reads as a pebble.
  else ctx.rotate(p.shape === "gem" ? Math.sin(p.turn) * 0.4 : p.turn);
  ctx.beginPath();
  if (p.shape === "confetti") {
    ctx.scale(1, Math.cos(p.turn * 2));
    ctx.rect(-s / 2, -s / 3, s, s * 0.66);
  } else if (p.shape === "gem") {
    [-0.5, -0.7, 0.5, -0.7, 1, -0.1, 0, 1, -1, -0.1].forEach((_, i, at) => {
      if (i % 2 === 0) ctx.lineTo(at[i] * s, at[i + 1] * s);
    });
    ctx.closePath();
  } else if (p.shape === "star") {
    for (let i = 0; i < 8; i++) {
      const radius = i % 2 ? s * 0.3 : s;
      ctx.lineTo(Math.cos((i * Math.PI) / 4) * radius, Math.sin((i * Math.PI) / 4) * radius);
    }
    ctx.closePath();
  } else {
    ctx.arc(0, 0, s * (p.shape === "dust" ? 1 + p.age * 1.5 : 0.9), 0, Math.PI * 2);
  }
  ctx.fill();
  if (p.shape !== "dust" && p.shape !== "confetti") ctx.stroke();
  if (p.shape === "gem") {
    ctx.beginPath();
    ctx.moveTo(-s * 0.5, -s * 0.7);
    ctx.lineTo(s * 0.5, -s * 0.7);
    ctx.lineTo(s * 0.35, -s * 0.1);
    ctx.lineTo(-s * 0.35, -s * 0.1);
    ctx.fillStyle = "rgb(255 255 255 / 0.55)";
    ctx.fill();
  }
  ctx.restore();
}

/** Confetti, coins and the like, drawn over the page without getting in the way of clicks. */
export default function Particles({ burst }: { burst: Burst | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const frame = useRef(0);
  const lastId = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!burst || burst.id === lastId.current || !element || !ctx) return;
    lastId.current = burst.id;
    if (reducedMotion()) return;
    element.width = window.innerWidth;
    element.height = window.innerHeight;
    particles.current.push(...launch(burst, element.width, element.height));

    let before = performance.now();
    const step = (now: number) => {
      const seconds = Math.min(0.05, Math.max(0, now - before) / 1000);
      before = now;
      ctx.clearRect(0, 0, element.width, element.height);
      particles.current = particles.current.filter((p) => p.age < p.life && p.y < element.height * 1.1);
      for (const p of particles.current) {
        p.age += seconds;
        p.vy += element.height * (p.shape === "dust" ? 0.1 : 0.9) * seconds;
        p.vx *= 1 - 0.6 * seconds;
        p.x += p.vx * seconds;
        p.y += p.vy * seconds;
        p.turn += p.spin * seconds;
        if (p.age < p.life) draw(ctx, p);
      }
      if (particles.current.length) frame.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(step);
  }, [burst]);

  return <canvas ref={canvas} className={css.particles} aria-hidden="true" />;
}
