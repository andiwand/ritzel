// The drivetrain seen from above, with the front of the bike at the top. Every bar is a cog or a chainring
// on its edge: large cogs on the left, small ones on the right, as on the bike. The chain runs to the gear
// that is in use. Which chainring that is isn't known yet, so there the chain fades out.
export function picture({ rear = null, front = null } = {}) {
  const count = rear?.count ?? 12;
  const gap = 242 / (count - 1);
  const x = i => 59 + gap * i;
  const wide = Math.min(11, gap * 0.52);
  const bar = (cx, cy, length, on, w = wide) =>
    `<rect class="${on ? "on" : "bar"}" x="${(cx - w / 2).toFixed(1)}" y="${(cy - length / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${length.toFixed(1)}" rx="${(w / 2).toFixed(1)}"/>`;
  const rings = [[167, 88], [193, 122]];
  let cogs = "";
  for (let i = 0; i < count; i++) {
    const size = 1 - i / (count - 1);
    cogs += bar(x(i), 198, 42 + 84 * size ** 1.35, rear?.number === i + 1);
  }
  let chain = "";
  if (rear) {
    const from = x(rear.number - 1);
    const to = front ? rings[front.number - 1][0] : 180;
    chain = front
      ? `<path class="chain" d="M${from.toFixed(1)},198L${to},64"/>`
      : [[1, 0, 0.34], [0.5, 0.4, 0.5], [0.2, 0.56, 0.64]].map(([opacity, a, b]) => {
          const at = t => `${(from + (to - from) * t).toFixed(1)},${(198 - 134 * t).toFixed(1)}`;
          return `<path class="chain" opacity="${opacity}" d="M${at(a)}L${at(b)}"/>`;
        }).join("");
  }
  return `<svg class="drive" viewBox="32 0 296 264" aria-hidden="true">
<path class="axle" d="M134,64H226M38,198H322"/>${rings.map(([cx, length], i) => bar(cx, 64, length, front?.number === i + 1, 12)).join("")}${cogs}${chain}</svg>`;
}
