// The rear of the drivetrain from the right side of the bike, in true proportions: the cassette, the chain with
// its half-inch links and the derailleur with its two pulleys. The chain lies on the gear that is in use and
// leaves the picture towards the front, because which chainring it is on isn't known for sure yet.
// How many teeth the cogs have is an example. The bike only tells the number of the gear.
const { PI, sin, cos, atan2, asin, hypot, round, max, min } = Math;
const scale = 1.5;
const pitch = 12.7 * scale;
const radius = teeth => pitch / (2 * sin(PI / teeth));
const f = (x, y) => `${+x.toFixed(1)},${+y.toFixed(1)}`;
const cassette = { 12: [34, 30, 27, 24, 21, 19, 17, 15, 14, 13, 12, 11], 11: [34, 30, 27, 25, 23, 21, 19, 17, 15, 13, 11] };
const teethOf = count => cassette[count]
  ?? Array.from({ length: count }, (_, i) => count === 1 ? 17 : round(34 * (11 / 34) ** (i / (count - 1))));

// A cog around 0,0. The rollers of the chain sit in the valleys; one valley lies at the angle `from`.
function cog(teeth, from = -PI / 2) {
  const middle = radius(teeth);
  const tip = middle + 2.7 * scale;
  const seat = 4.1 * scale;
  const step = 2 * PI / teeth;
  let path = "";
  for (let i = 0; i < teeth; i++) {
    const a = from + i * step;
    const at = (angle, r) => f(r * cos(angle), r * sin(angle));
    const w = seat / middle;
    path += `${i ? "L" : "M"}${at(a - w * 0.93, middle - 0.2 * seat)}Q${at(a - w * 0.55, middle - seat)} ${at(a, middle - seat)}Q${at(a + w * 0.55, middle - seat)} ${at(a + w * 0.93, middle - 0.2 * seat)}L${at(a + step / 2 - 0.9 * scale / tip, tip)}L${at(a + step / 2 + 0.9 * scale / tip, tip)}`;
  }
  return `${path}Z`;
}

// The straight piece of chain between two wheels. spin is 1 when the chain runs around it from the top to the back.
function between(a, b) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const angle = atan2(dy, dx) + asin((b.spin * b.r - a.spin * a.r) / hypot(dx, dy));
  const on = w => [w.x - sin(angle) * w.r * w.spin, w.y + cos(angle) * w.r * w.spin];
  return [on(a), on(b)];
}

function drivetrain(rear) {
  const teeth = teethOf(rear?.count ?? 12);
  const index = rear ? min(teeth.length, max(1, rear.number)) - 1 : (teeth.length - 1) >> 1;
  const size = (teeth[index] - 11) / 23;
  const wheel = { x: 0, y: 0, r: radius(teeth[index]), spin: 1 };
  const small = radius(12);
  const guide = { x: 14, y: wheel.r + 31 * scale, r: small, spin: -1 };
  // A large cog takes up more chain, so the cage swings to the front.
  const swing = (76 - 38 * size) * PI / 180;
  const tension = { x: guide.x + 58 * scale * cos(swing), y: guide.y + 58 * scale * sin(swing), r: small, spin: 1 };
  const ring = { x: 410 * scale, y: 0, r: radius(50), spin: 1 };

  const top = between(ring, wheel);
  const runs = [between(wheel, guide), between(guide, tension), between(tension, ring)];
  const wheels = [wheel, guide, tension];
  let path = `M${f(...top[1])}`;
  let length = 0;
  let point = top[1];
  const turned = [];
  wheels.forEach((w, i) => {
    const [out, next] = runs[i];
    const a = atan2(point[1] - w.y, point[0] - w.x);
    const b = atan2(out[1] - w.y, out[0] - w.x);
    // The first roller on this wheel, so that the teeth meet the links.
    turned.push(a - w.spin * ((pitch - length % pitch) % pitch) / w.r);
    const arc = ((w.spin * (a - b)) % (2 * PI) + 2 * PI) % (2 * PI);
    path += `A${f(w.r, w.r)} 0 ${arc > PI ? 1 : 0} ${w.spin > 0 ? 0 : 1} ${f(...out)}L${f(...next)}`;
    length += arc * w.r + hypot(next[0] - out[0], next[1] - out[1]);
    point = next;
  });
  return { teeth, index, guide, tension, turned, chain: [path, `M${f(...top[1])}L${f(...top[0])}`] };
}

const layer = (name, width, dash, paths) =>
  `<g class="${name}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ""}>${paths.map(d => `<path d="${d}"/>`).join("")}</g>`;

export function picture({ rear = null } = {}) {
  const { teeth, index, guide, tension, turned, chain } = drivetrain(rear);
  const link = pitch.toFixed(2);
  const cogs = teeth.map((n, i) => {
    const on = rear && i === index;
    const holes = i < 2 ? Array.from({ length: 12 }, (_, k) => `<circle r="4" cx="${(radius(n) - 13).toFixed(1)}" transform="rotate(${k * 30 + 15 * i})"/>`).join("") : "";
    return `<path class="${on ? "on" : i % 2 ? "cog b" : "cog"}" d="${cog(n, on || !rear && i === index ? turned[0] : -PI / 2 + i)}"/>${holes ? `<g class="hole">${holes}</g>` : ""}`;
  }).join("");
  const pulley = (w, i) => `<g transform="translate(${f(w.x, w.y)})"><path class="pulley" d="${cog(12, turned[i])}"/><circle class="hub" r="12"/><circle class="pin" r="4.5"/></g>`;
  const cage = 15;
  return `<svg class="drive${rear ? "" : " idle"}" viewBox="-112 -112 330 336" aria-hidden="true">
${cogs}<circle class="lock" r="23"/><g class="notch">${Array.from({ length: 12 }, (_, k) => `<rect x="-1.5" y="-22" width="3" height="5" transform="rotate(${k * 30})"/>`).join("")}</g><circle class="hub" r="14"/><circle class="pin" r="6"/>
${pulley(guide, 1)}${pulley(tension, 2)}
<g class="chain">${layer("edge", 15.5, "", chain)}${layer("inner", 11, "", chain)}${layer("edge", 16.5, `${link} ${link}`, chain)}${layer("outer", 13, `${link} ${link}`, chain)}${layer("rivet", 5, `.01 ${(pitch - 0.01).toFixed(2)}`, chain)}</g>
<path class="arm" d="M10,26L${f(guide.x + 3, guide.y - 22)}"/><path class="arm slim" d="M${f(guide.x, guide.y)}L${f(tension.x, tension.y)}"/>
<path class="body" d="M-4,30C-14,${(guide.y * 0.45).toFixed(1)} ${f(guide.x - 30, guide.y - 30)} ${f(guide.x - 20, guide.y - 6)}A20,20 0 0 0 ${f(guide.x + 19, guide.y + 4)}C${f(guide.x + 34, guide.y - 24)} 32,${(guide.y * 0.5).toFixed(1)} 22,28A14,14 0 0 0 -4,30Z"/>
<path class="shine" d="M7,40C6,${(guide.y * 0.5).toFixed(1)} ${f(guide.x - 8, guide.y - 26)} ${f(guide.x - 3, guide.y - 12)}"/>
<circle class="bolt" cx="9" cy="28" r="6"/><circle class="bolt" cx="${tension.x.toFixed(1)}" cy="${tension.y.toFixed(1)}" r="${(cage / 3).toFixed(1)}"/>
</svg>`;
}
