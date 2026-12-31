"use client";
/** Quilted puffer jacket that unzips in real 3D in front of the camera, then parts to reveal the showroom. */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const TEETH = 90;
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;

export default function Intro3D({ ms, delay, color, label, onDone, detail }: { ms: number; delay: number; color: string; label: string; onDone: () => void; detail: number }) {
  const COLS = Math.round(48 * detail), ROWS = Math.round(140 * detail);
  const { camera } = useThree();
  const root = useRef<THREE.Group>(null), pull = useRef<THREE.Group>(null);
  const teeth = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)];
  const clock = useRef(0), done = useRef(false);
  const map = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 1024;
    const g = c.getContext("2d")!; g.fillStyle = color; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 7; i++) { // seams between the quilted baffles
      const y = (i / 7) * 1024; g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, y - 4, 1024, 8);
      g.strokeStyle = "rgba(255,255,255,.18)"; g.setLineDash([9, 7]); g.beginPath(); g.moveTo(0, y + 10); g.lineTo(1024, y + 10); g.stroke(); g.setLineDash([]);
    }
    g.fillStyle = "#f1ede4"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 150px sans-serif";
    g.fillText(label, 512, 512, 800);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }, [color, label]);
  const halves = useMemo(() => [-1, 1].map((side) => {
    const g = new THREE.PlaneGeometry(0.5, 1, COLS, ROWS);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (side > 0 ? 0.5 : 0));
    return { g, side };
  }), [COLS, ROWS]);
  useEffect(() => () => { map.dispose(); halves.forEach((h) => h.g.dispose()); }, [map, halves]);

  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    clock.current += Math.min(dt, 0.25) * 1000;
    const p = clamp((clock.current - delay - 500) / Math.max(ms, 1), 0, 1);
    const zip = smooth(p, 0, 0.62), part = smooth(p, 0.55, 1);
    const distance = 1.2, h = 2 * distance * Math.tan((cam.fov * Math.PI) / 360) * 1.12, w = h * cam.aspect;
    root.current!.position.copy(cam.position); root.current!.quaternion.copy(cam.quaternion);
    root.current!.translateZ(-distance);
    const pullY = 0.46 - zip * 1.02; // in jacket units, top to bottom
    const gapAt = (y: number) => Math.max(0, y - pullY) * 0.34 * smooth(zip, 0, 0.15);
    for (const { g, side } of halves) {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = (i % (COLS + 1)) / COLS, v = 0.5 - Math.floor(i / (COLS + 1)) / ROWS; // u: left→right of this half
        const fromZip = side > 0 ? u : 1 - u;
        const x = side * (fromZip * 0.5 + gapAt(v) * (1 - fromZip * 0.7) + part * 0.75);
        const baffle = Math.pow(Math.abs(Math.sin((v + 0.5) * 7 * Math.PI)), 0.45);
        const edge = smooth(fromZip, 0, 0.06);
        const wrinkle = Math.sin(v * 61 + u * 23) * Math.sin(u * 37 + v * 11) * 0.004;
        pos.setXYZ(i, x * w, v * h, (baffle * 0.055 * edge + wrinkle) * h + Math.min(0.12, gapAt(v)) * (1 - fromZip) * h * 0.5);
      }
      pos.needsUpdate = true; g.computeVertexNormals();
    }
    const m = new THREE.Object3D();
    teeth.forEach((ref, n) => {
      const side = n ? 1 : -1;
      for (let i = 0; i < TEETH; i++) {
        const v = 0.5 - (i + n * 0.5) / TEETH;
        m.position.set(side * (gapAt(v) + 0.0025 + part * 0.75) * w, v * h, 0.01 * h + Math.min(0.12, gapAt(v)) * h * 0.5);
        m.scale.set(0.014 * h, 0.0065 * h, 0.008 * h); m.updateMatrix(); ref.current!.setMatrixAt(i, m.matrix);
      }
      ref.current!.instanceMatrix.needsUpdate = true;
    });
    pull.current!.position.set(-part * 0.75 * w, pullY * h, 0.03 * h);
    pull.current!.scale.setScalar(h);
    if (p >= 1 && !done.current) { done.current = true; onDone(); }
  });

  return (
    <group ref={root} renderOrder={10}>
      <pointLight position={[0.5, 0.6, 0.9]} intensity={1.6} color="#fff0e0" />
      {halves.map(({ g, side }) => (
        <mesh key={side} geometry={g} frustumCulled={false}>
          <meshPhysicalMaterial map={map} roughness={0.5} clearcoat={0.35} clearcoatRoughness={0.45} bumpMap={map} bumpScale={0.6} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {teeth.map((ref, i) => (
        <instancedMesh key={i} ref={ref} args={[undefined, undefined, TEETH]} frustumCulled={false}>
          <boxGeometry /><meshStandardMaterial color="#d9d6cf" metalness={0.9} roughness={0.25} />
        </instancedMesh>
      ))}
      <group ref={pull}>
        <mesh><boxGeometry args={[0.032, 0.026, 0.016]} /><meshStandardMaterial color="#e4e1da" metalness={0.9} roughness={0.2} /></mesh>
        <mesh position={[0, -0.05, 0.006]}><boxGeometry args={[0.014, 0.075, 0.005]} /><meshStandardMaterial color="#cfccc4" metalness={0.9} roughness={0.3} /></mesh>
      </group>
    </group>
  );
}
