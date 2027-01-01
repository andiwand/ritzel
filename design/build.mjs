// Draws design/ritzel.html from the screens of the app itself: node design/build.mjs
import fs from "node:fs";
import { app, start } from "../website/app/views.js";

const read = path => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const data = (path, type) => `data:${type};base64,${fs.readFileSync(new URL(path, import.meta.url)).toString("base64")}`;
const icon = data("../website/icon.svg", "image/svg+xml");
const font = read("../website/style.css").match(/@font-face\{.*\}/)[0].replace("font/Archivo.woff2", data("../website/font/Archivo.woff2", "font/woff2"));
const css = read("../website/app/app.css");
const site = read("../website/style.css").replace(/@font-face\{.*\}/, "");

// The demo profile of di2/src/session.cpp
const demoProfile = {
  components: [["rearDerailleur", "RD-R7150", "4.3.1"], ["frontDerailleur", "FD-R7150", "4.2.0"], ["leftShifter", "ST-R7170-L", "4.3.0"],
    ["rightShifter", "ST-R7170-R", "4.3.0"], ["battery", "BT-DN300", "4.2.0"]].map(([role, model, firmware]) => ({ role, model, firmware })),
  settings: { chainrings: [50, 34], modes: { S1: "semiSynchronized", S2: "synchronized" }, multiShift: true, adjustment: { front: 0, rear: -2 } },
  examples: { activeMode: "manual", shiftSpeed: "normal", shiftLimit: 2, buttons: { leftX: "frontUp", leftY: "frontDown", rightX: "rearUp", rightY: "rearDown" } },
};
const ride = { battery: 86, rear: { number: 7, count: 12 }, model: "RD-R7150", firmware: "4.3.1", demoProfile };
const none = { battery: null, rear: null, model: null, firmware: null, demoProfile: null };
let ids = 0;
const state = (more = {}, snapshot = ride, status = "connected", issue = null) =>
  ({ link: { status, snapshot, issue }, support: "available", demo: !!snapshot.demoProfile, tab: "bike", detail: null, changes: {}, pending: null, icon, id: `d${ids++}-`, ...more });
const detail = (key, more = {}) => state({ tab: "settings", detail: key, ...more });

const phone = (title, text, s, dark = "") => `<figure><div class="phone ${dark}"><div class="frame">${app(s)}</div></div><figcaption><b>${title}</b>${text}</figcaption></figure>`;
const browser = (s, dark = "") => `<div class="window ${dark}"><div class="chrome"><i></i><i></i><i></i><span>andiwand.github.io/ritzel</span></div><div class="frame">${app(s)}</div></div>`;
const row = (id, title, text, body) => `<section id="${id}"><div class="in"><h2>${title}</h2><p>${text}</p></div><div class="row">${body}</div></section>`;

const page = read("../website/index.html").match(/<div id="site"[\s\S]*?<\/footer>\n<\/div>/)[0]
  .replace(/<div id="start">.*?<\/div>/, `<div id="start">${start(state({}, none, "idle"))}</div>`).replaceAll('src="icon.svg"', `src="${icon}"`)
  .replace(/ id="[^"]*"/g, "").replace(/href="(#|\.\/)[^"]*"/g, "");

fs.writeFileSync(new URL("ritzel.html", import.meta.url), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ritzel app design</title>
<meta name="claude:search" content="Screen design for Ritzel, a web app that sets up the electronic shifting of a bike. Shows phone screens, the same app in a wide browser window, the website and the logo. The cassette, chain and derailleur are drawn on marigold, with white cards below. A UI mock-up to review.">
<style>${font}
${css}
${site.replace(/\n(html|body)\{[^\n]*/g, "")}
html{color-scheme:light;scroll-behavior:smooth;scroll-padding-top:20px}
body{margin:0;background:#fff;color:#1d2023;font:400 18px/1.5 Archivo,system-ui,sans-serif;overflow-x:clip}
body>header{background:#ffc524}.in{max-width:1240px;margin:auto;padding-inline:max(20px,4vw)}
body>header .in{display:grid;grid-template-columns:auto minmax(0,1fr);gap:clamp(24px,5vw,72px);align-items:center;padding-block:clamp(40px,7vw,90px)}
body>header img{display:block;width:clamp(84px,16vw,210px)}
body>header h1{margin:0;font-size:clamp(34px,5vw,60px);font-weight:600;letter-spacing:-.035em;line-height:1.02;text-wrap:balance}
body>header p{margin:18px 0 0;max-width:38em}body>header nav{display:flex;flex-wrap:wrap;gap:4px 22px;margin-top:20px}body>header a{color:inherit;font-weight:600;padding-block:8px;text-underline-offset:.25em}
body>section{padding-block:clamp(44px,6vw,80px) 0}body>section:last-of-type{padding-bottom:80px}
body>section>.in>h2{margin:0;font-size:clamp(28px,3.6vw,42px);font-weight:600;letter-spacing:-.03em;line-height:1.1}body>section>.in>p{margin:10px 0 0;max-width:40em;color:#5d6368}
.row{display:flex;flex-wrap:wrap;gap:48px 40px;max-width:1240px;margin:auto;padding:34px max(20px,4vw) 10px}
figure{width:352px;max-width:100%;margin:0}figure{zoom:.74}figcaption{margin-top:26px;font-size:20px;line-height:1.4;color:#5d6368}figcaption b{display:block;color:#1d2023;font-weight:600}
.phone{color-scheme:light;height:760px;border-radius:46px;overflow:hidden;box-shadow:0 0 0 8px #101213,0 0 0 9.5px #777c80,0 26px 40px -18px #0006}
@media(max-width:760px){figure{zoom:1;margin-inline:auto}figcaption{font-size:16px}}
.phone .frame,.window .frame{height:100%}.phone .field{padding-top:20px}
.night{color-scheme:dark}
.window{width:1100px;zoom:var(--fit,1);color-scheme:light;border-radius:16px;overflow:hidden;box-shadow:0 0 0 1px #0002,0 26px 44px -22px #0007}
.window.night{color-scheme:dark}
.chrome{display:flex;align-items:center;gap:7px;height:36px;padding:0 14px;background:#e8e8e5;color:#5d6368;font-size:14px}.chrome i{width:10px;height:10px;border-radius:50%;background:#bdbeba}.chrome span{margin:auto;padding-right:50px}
.window>.frame{height:680px}.window>.web{height:auto}.window .first{min-height:0}
.rules{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:12px;margin-top:28px}
.rules div{padding:22px;border-radius:22px;background:#f5f5f3}.rules b{display:block;font-weight:600}.rules p{margin:6px 0 0;font-size:16px;color:#5d6368}.rules svg{display:block;width:100%;height:120px;margin-bottom:14px}
.logos{display:flex;flex-wrap:wrap;align-items:end;gap:26px;margin-top:28px}.logos img{display:block}
</style></head><body>
<header><div class="in"><img src="${icon}" alt="The logo: a white cog on graphite, one slice of it marigold"><div><h1>The bike above, the settings below</h1>
<p>One app for the phone and the browser. You always see the bike first: the chain lies on the gear you're in, and the derailleur follows. The values are those of the demo bike.</p>
<nav><a href="#phone">Phone</a><a href="#settings">Settings</a><a href="#trouble">Trouble</a><a href="#web">Web app</a><a href="#website">Website</a><a href="#rules">Rules</a></nav></div></div></header>
${row("phone", "On the phone", "The gear is large enough to read from beside the bike. Cards below hold one thing each.",
  phone("Your bike", "Gear, battery and what is on the bike.", state())
  + phone("Example live readings", "Reported positions and battery levels. Missing values stay unknown.", state({}, { ...none, battery: 50, rear: { number: 7, count: 12 }, unverifiedFront: { number: 1, count: 2 }, leftCell: "high", rightCell: "high" }))
  + phone("Battery low", "Red is only for this, and the text says it too.", state({}, { ...ride, battery: 12 }), "")
  + phone("Dark", "Marigold moves from the ground to the chain.", state(), "night"))}
${row("settings", "Settings", "Each one is a sentence in the list and a page of its own. So far they only work on the demo bike.",
  phone("All settings", "The value is there before you tap.", state({ tab: "settings" }))
  + phone("Buttons", "The two buttons behind each brake lever, in the colours of their labels.", detail("buttons"))
  + phone("A change", "Now and then, side by side. Nothing happens before you say so.", detail("buttons", { pending: { key: "rightX", from: "rearUp", to: "rearDown" } }))
  + phone("After a change", "Keep the demo change or undo it.", detail("buttons", { changes: { rightX: "rearDown" }, pending: { key: "rightX", from: "rearUp", to: "rearDown", done: true } }))
  + phone("Shift mode", "Said in words, with the bike's own S1 and S2.", detail("modes"))
  + phone("Shift points", "Example rear gears for each front shift.", detail("modes", { changes: { mode: "S2" } }))
  + phone("Drivetrain", "Choose chainring and cassette sizes.", detail("drivetrain"))
  + phone("Wireless", "Example transmission choices.", detail("wireless"))
  + phone("Maintenance", "Example shifter status and checks.", detail("maintenance"))
  + phone("Multi-shift", "Speed and limit only show when it is on.", detail("multi"))
  + phone("Fine adjustment", "One step at a time.", detail("adjust"))
  + phone("Backup", "Save and compare visible settings locally. Bike restore is unavailable.", state({ tab: "backup" }))
  + phone("Dark", "", detail("adjust"), "night"))}
${row("trouble", "When something is wrong", "The colour goes when the bike does. The text says what to do next.",
  phone("Choosing", "The browser shows its own list on top.", state({}, none, "choosing"))
  + phone("Connecting", "It can always be stopped.", state({}, none, "connecting"))
  + phone("No answer", "", state({}, none, "failed", "timeout"))
  + phone("Connection lost", "", state({}, none, "lost"))
  + phone("Settings of a real bike", "Not readable yet, and it says so.", state({ tab: "settings" }, { ...none, battery: 71, rear: { number: 9, count: 12 } })))}
${row("web", "The web app in a wide window", "The bike stays on the left while you go through the settings on the right.", browser(state()) + browser(detail("buttons")) + browser(detail("adjust", { pending: { key: "rear", from: -2, to: -1 } })) + browser(state({ tab: "settings" }), "night"))}
${row("website", "The website", "Its first screen is the app's first screen. Connect or try the demo, and the page becomes the app. Installed, it opens there directly.", `<div class="window"><div class="chrome"><i></i><i></i><i></i><span>andiwand.github.io/ritzel</span></div><div class="web">${page}</div></div><figure><div class="phone" style="height:1180px">${page}</div></figure>`)}
<section id="rules"><div class="in"><h2>What holds it together</h2>
<div class="rules">
<div><b>Marigold</b><p>The bike, when it is there. In the dark and in the logo, the one part in use.</p></div>
<div><b>Graphite</b><p>What is in use or chosen: the gear, the chain, the main button.</p></div>
<div><b>The chain leaves the picture</b><p>Which chainring it runs to isn't known for sure yet, so the drawing stays at the rear.</p></div>
<div><b>Plain sentences</b><p>Archivo, in one or two weights. Every page opens with what matters.</p></div>
</div>
<div class="logos">${[160, 96, 48, 32, 16].map(n => `<img src="${icon}" width="${n}" height="${n}" alt="">`).join("")}</div>
</div></section>
<script>
{
// Fit the desktop previews to the available width.
const fit = () => { const row = document.querySelector("#web .row"), pad = parseFloat(getComputedStyle(row).paddingLeft); document.body.style.setProperty("--fit", Math.min(1, (row.clientWidth - 2 * pad) / 1100)); };
addEventListener("resize", fit);
fit();
}
</script>
</body></html>
`);
