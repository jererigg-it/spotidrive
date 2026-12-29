// The road's geometry: turns a curve into a road that narrows with distance, and
// cuts it into stretches, one for each song. No React here, so it can be tested.

/** A Bézier curve: start, two control points and end, as x, y, x, y… */
export type Curve = [number, number, number, number, number, number, number, number];
export type Point = { x: number; y: number };
export type Road = ReturnType<typeof makeRoad>;

const STEPS = 60; // points for each curve

/** `near` and `far` are the road's width at its start and end. */
export function makeRoad(curves: Curve[], near: number, far: number) {
  const points: Point[] = [];
  curves.forEach((c, k) => {
    for (let i = k ? 1 : 0; i <= STEPS; i++) {
      const t = i / STEPS;
      const u = 1 - t;
      const f = (a: number) => u * u * u * c[a] + 3 * u * u * t * c[a + 2] + 3 * u * t * t * c[a + 4] + t * t * t * c[a + 6];
      points.push({ x: f(0), y: f(1) });
    }
  });
  // How far along the road each point is.
  const along = [0];
  for (let i = 1; i < points.length; i++) {
    along.push(along[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  const total = along[along.length - 1];

  const width = (part: number) => near + (far - near) * part;

  /** The middle of the road at `part` of the way (0 to 1), and which way is sideways. */
  function at(part: number) {
    const d = Math.max(0, Math.min(1, part)) * total;
    let i = 1;
    while (i < along.length - 1 && along[i] < d) i++;
    const a = points[i - 1];
    const b = points[i];
    const r = (d - along[i - 1]) / (along[i] - along[i - 1] || 1);
    const h = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r, nx: -(b.y - a.y) / h, ny: (b.x - a.x) / h };
  }

  /** An SVG path for the road between two places. `share` of its width is covered. */
  function strip(from: number, to: number, share: number): string {
    if (to - from < 0.002) return "";
    const left: string[] = [];
    const right: string[] = [];
    const n = Math.max(3, Math.ceil((to - from) * 180));
    for (let i = 0; i <= n; i++) {
      const f = from + ((to - from) * i) / n;
      const p = at(f);
      const w = (width(f) * share) / 2;
      left.push(`${(p.x + p.nx * w).toFixed(1)} ${(p.y + p.ny * w).toFixed(1)}`);
      right.unshift(`${(p.x - p.nx * w).toFixed(1)} ${(p.y - p.ny * w).toFixed(1)}`);
    }
    return `M${left.join("L")}L${right.join("L")}Z`;
  }

  /** The dashed line down the middle. */
  function dashes(from: number, to: number, count: number): string {
    let d = "";
    const step = (to - from) / count;
    for (let i = 0; i < count; i++) d += strip(from + step * (i + 0.25), from + step * (i + 0.75), 0.09);
    return d;
  }

  return { at, width, strip, dashes };
}

export type Box = { x: number; y: number; width: number; height: number };

const GAP = 8; // between the road and a label

type Label = { from: number; to: number; width: number; height: number };

/**
 * Finds the closest free place to its own stretch of road for each label, in
 * order. One that would cover the road, another label or anything in `avoid`, or
 * that would seem to belong to another stretch, is left out.
 */
export function placeLabels<T extends Label>(road: Road, wanted: T[], avoid: Box[], area: Box): (T & Point)[] {
  const whole = sample(road, 0, 1);
  const taken = [...avoid];
  const placed: (T & Point)[] = [];
  for (const label of wanted) {
    const own = sample(road, label.from, label.to);
    const middle = road.at((label.from + label.to) / 2);
    let best: { box: Box; score: number } | null = null;
    for (const box of spots(road, label, area)) {
      if (!inside(box, area) || taken.some((other) => overlap(box, other))) continue;
      const toRoad = distance(whole, box);
      const toOwn = distance(own, box);
      if (toRoad < 2 || toOwn > toRoad + 12) continue;
      const score = 2 * toOwn + Math.hypot(box.x + box.width / 2 - middle.x, box.y + box.height / 2 - middle.y);
      if (!best || score < best.score) best = { box, score };
    }
    if (!best) continue;
    taken.push(best.box);
    placed.push({ ...label, x: best.box.x, y: best.box.y });
  }
  return placed;
}

/** Places to try, all around the stretch. */
function spots(road: Road, { from, to, width, height }: Label, area: Box): Box[] {
  const boxes: Box[] = [];
  for (let i = 0; i <= 10; i++) {
    const part = from + ((to - from) * i) / 10;
    const p = road.at(part);
    // A sloping road needs more room sideways than one going straight up.
    for (const extra of [0, 14, 30]) {
      const away = road.width(part) / 2 + GAP + extra;
      for (const shift of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const y = p.y - height / 2 + shift * height;
        const x = p.x - width / 2 + shift * width;
        boxes.push(
          { x: p.x + away, y, width, height },
          { x: p.x - away - width, y, width, height },
          { x, y: p.y - away - height, width, height },
          { x, y: p.y + away, width, height },
        );
      }
    }
  }
  // Slide any that stick out at the side back onto the screen.
  return boxes.map((box) => ({ ...box, x: Math.max(area.x, Math.min(area.x + area.width - width, box.x)) }));
}

type Dot = Point & { half: number };

function sample(road: Road, from: number, to: number): Dot[] {
  const count = Math.max(8, Math.ceil((to - from) * 120));
  return Array.from({ length: count + 1 }, (_, i) => {
    const part = from + ((to - from) * i) / count;
    const { x, y } = road.at(part);
    return { x, y, half: road.width(part) / 2 };
  });
}

/** From the edge of the road to the box. Below zero, it's on the road. */
function distance(dots: Dot[], box: Box): number {
  let least = Infinity;
  for (const p of dots) {
    const dx = Math.max(box.x - p.x, 0, p.x - box.x - box.width);
    const dy = Math.max(box.y - p.y, 0, p.y - box.y - box.height);
    least = Math.min(least, Math.hypot(dx, dy) - p.half);
  }
  return least;
}

const inside = (a: Box, b: Box) =>
  a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width + 4 && b.x < a.x + a.width + 4 && a.y < b.y + b.height + 4 && b.y < a.y + a.height + 4;
