/** Textures drawn in code, so the room looks finished before any texture is uploaded. */
import * as THREE from "three";
const cache = new Map<string, THREE.CanvasTexture>();
function make(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, rnd: () => number) => void, repeat: [number, number], color = true) {
  const id = key + repeat.join();
  let t = cache.get(id);
  if (!t) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    draw(c.getContext("2d")!, rnd);
    t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    cache.set(id, t);
  }
  return t;
}
export const wood = (color: string, repeat: [number, number] = [1, 1]) => make("wood" + color, 256, 1024, (g, r) => {
  g.fillStyle = color; g.fillRect(0, 0, 256, 1024);
  for (let i = 0; i < 260; i++) {
    const x = r() * 256, sway = r() * 14;
    g.strokeStyle = r() > 0.45 ? `rgba(0,0,0,${0.05 + r() * 0.22})` : `rgba(255,190,150,${r() * 0.1})`;
    g.lineWidth = 0.5 + r() * 3; g.beginPath(); g.moveTo(x, 0);
    g.bezierCurveTo(x + sway, 300, x - sway, 700, x, 1024); g.stroke();
  }
}, repeat);
export const plaster = (color: string, repeat: [number, number] = [3, 2]) => make("plaster" + color, 512, 512, (g, r) => {
  g.fillStyle = color; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() > 0.5 ? "rgba(255,255,255,.05)" : "rgba(80,50,30,.04)"; g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); }
}, repeat);
export const stone = (color: string, repeat: [number, number] = [4, 8]) => make("stone" + color, 512, 512, (g, r) => {
  g.fillStyle = color; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = r() > 0.5 ? "rgba(255,255,255,.22)" : "rgba(120,90,70,.12)"; g.lineWidth = r() * 2.5;
    let x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += (r() - 0.5) * 90; y += r() * 40; g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = "rgba(90,60,40,.18)"; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512);
}, repeat);
export const weave = () => make("weave", 128, 128, (g) => {
  g.fillStyle = "#808080"; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 3) { g.fillStyle = "rgba(255,255,255,.45)"; g.fillRect(i, 0, 1, 128); g.fillStyle = "rgba(0,0,0,.4)"; g.fillRect(0, i, 128, 1); }
}, [6, 8], false);
