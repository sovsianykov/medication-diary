// Generate local favicon assets. Next.js metadata in src/app/layout.tsx links them.
async function main() {
const { mkdir, writeFile } = await import("node:fs/promises");
const path = await import("node:path");
const React = await import("react");
const { ImageResponse } = await import("next/og.js");

const h = React.createElement;
function makeIcon(size, maskable = false) {
  return h("svg", { width: size, height: size, viewBox: "0 0 256 256" },
  h("defs", null,
    h("linearGradient", { id: "background", x1: "0", y1: "0", x2: "1", y2: "1" },
      h("stop", { offset: "0%", stopColor: "#5740a7" }),
      h("stop", { offset: "100%", stopColor: "#271c5c" })),
    h("linearGradient", { id: "heart", x1: "0", y1: "0", x2: "1", y2: "1" },
      h("stop", { offset: "0%", stopColor: "#ffb0ca" }),
      h("stop", { offset: "100%", stopColor: "#f06b9e" }))),
  h("rect", { x: 0, y: 0, width: 256, height: 256, rx: maskable ? 0 : 62, fill: "url(#background)" }),
  h("g", { transform: maskable ? "translate(38 38) scale(.7)" : undefined },
  h("circle", { cx: 128, cy: 128, r: 101, fill: "none", stroke: "#c6b8ff", strokeWidth: 3, strokeOpacity: 0.6 }),
  h("path", { d: "M128 193 C109 176 58 145 58 105 C58 70 101 55 128 86 C155 55 198 70 198 105 C198 145 147 176 128 193Z", fill: "url(#heart)" }),
  h("path", { d: "M48 128 H91 L103 108 L115 150 L130 94 L143 128 H208", fill: "none", stroke: "#fff", strokeWidth: 8, strokeLinecap: "round", strokeLinejoin: "round" })));
}

async function png(size, maskable = false) {
  const image = new ImageResponse(makeIcon(size, maskable), { width: size, height: size });
  return Buffer.from(await image.arrayBuffer());
}

  const output = path.join(process.cwd(), "public");
  await mkdir(output, { recursive: true });
  const [small, normal, apple, icon192, icon512, maskable] = await Promise.all([png(32), png(64), png(180), png(192), png(512), png(512, true)]);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
  header[6] = 32; header[7] = 32;
  header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
  header.writeUInt32LE(small.length, 14); header.writeUInt32LE(22, 18);
  await Promise.all([
    writeFile(path.join(output, "favicon.ico"), Buffer.concat([header, small])),
    writeFile(path.join(output, "favicon.png"), normal),
    writeFile(path.join(output, "apple-touch-icon.png"), apple),
    writeFile(path.join(output, "icon-192.png"), icon192),
    writeFile(path.join(output, "icon-512.png"), icon512),
    writeFile(path.join(output, "icon-maskable-512.png"), maskable),
  ]);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
