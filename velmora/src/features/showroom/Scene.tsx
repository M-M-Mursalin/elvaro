"use client";
import { ContactShadows, Environment, Lightformer, MeshReflectorMaterial, OrbitControls, PerformanceMonitor, RoundedBox, TransformControls, useProgress, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { Component, Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import Intro3D from "./Intro3D";
import { plaster, stone, weave, wood } from "./materials";
import { baysOf, fileUrl, itemsOf, moveTiming, qualityTier, type Stop, type Tier, type Vec } from "./model";

type Look = { yaw: number; pitch: number; zoom: number };
const UP = new THREE.Vector3(0, 1, 0);
// camera moves must take the configured time even when frames are slow, or the tour's pauses overtake them
gsap.ticker.lagSmoothing(0);

export type Pose = { pos: Vec; target: Vec; fov: number };

/** Eased camera moves along a gentle arc. In the editor the orbit controls take over once a move ends. */
function Rig({ doc, stop, look, instant, editor, dolly, onArrive }: { onArrive?: (id: string) => void; doc: any; stop: Stop; look: React.RefObject<Look>; instant: boolean; editor?: EditorProps; dolly: number }) {
  const { camera, size, controls } = useThree() as any;
  const cur = useRef<{ px: number; py: number; pz: number; tx: number; ty: number; tz: number; fov: number; id: string } | null>(null);
  const flying = useRef(true);
  const arrived = useRef(false); // set when a move ends, reported by the frame that draws it
  const dir = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    const portrait = size.width < size.height;
    const m = portrait && !editor ? stop.mobile : undefined;
    const pos = m?.position ?? stop.pos, target = m?.target ?? stop.target;
    const base = m?.fov ?? stop.fov, aspect = size.width / size.height;
    const fov = editor || m?.fov || aspect >= 1.2 ? base : Math.min(80, (2 * Math.atan(Math.tan((base * Math.PI) / 360) * Math.min(1.7, 1.2 / aspect)) * 180) / Math.PI);
    const to = { px: pos[0], py: pos[1], pz: pos[2], tx: target[0], ty: target[1], tz: target[2], fov };
    if (!cur.current) { cur.current = { ...to, id: stop.id }; flying.current = true; arrived.current = true; return; }
    const t = moveTiming(doc, cur.current.id, stop.id);
    if (editor && controls) Object.assign(cur.current, { px: camera.position.x, py: camera.position.y, pz: camera.position.z,
      tx: controls.target.x, ty: controls.target.y, tz: controls.target.z, fov: camera.fov });
    cur.current.id = stop.id; flying.current = true;
    look.current = { yaw: 0, pitch: 0, zoom: 0 };
    const from = { ...cur.current }, k = { v: 0 };
    arrived.current = false;
    const lift = Math.min(0.9, Math.hypot(to.px - from.px, to.pz - from.pz) * 0.12); // swing through the middle of the room
    const tween = gsap.to(k, { v: 1, duration: instant ? 0 : t.ms / 1000, delay: t.delay / 1000, ease: t.ease, overwrite: true,
      onUpdate: () => {
        const c = cur.current!, v = k.v;
        for (const key of ["px", "py", "pz", "tx", "ty", "tz", "fov"] as const) c[key] = from[key] + (to[key] - from[key]) * v;
        c.px -= Math.sign(from.px + to.px) * Math.sin(v * Math.PI) * lift;
      },
      onComplete: () => { Object.assign(cur.current!, to); arrived.current = true; } });
    return () => { tween.kill(); };
  }, [stop, size.width, size.height, instant, look, editor?.editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    const c = cur.current;
    if (!c) return;
    const cam = camera as THREE.PerspectiveCamera;
    if (editor && !flying.current) {
      const g = controls?.target ?? { x: c.tx, y: c.ty, z: c.tz };
      editor.pose.current = { pos: cam.position.toArray().map((n) => +n.toFixed(3)) as Vec, target: [g.x, g.y, g.z].map((n: number) => +n.toFixed(3)) as Vec, fov: cam.fov };
      return;
    }
    cam.position.set(c.px, c.py, c.pz + dolly);
    dir.set(c.tx - c.px, c.ty - c.py, c.tz - c.pz).applyAxisAngle(UP, look.current.yaw);
    cam.lookAt(c.px + dir.x, c.py + dir.y + look.current.pitch * dir.length(), c.pz + dolly + dir.z);
    const fov = THREE.MathUtils.clamp(c.fov + look.current.zoom, 15, 100);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    (window as any).__camera = [c.px, c.py, c.pz + dolly].map((n) => +n.toFixed(2));
    if (arrived.current) { arrived.current = false; onArrive?.(c.id); }
    if (editor && controls) {
      controls.target.set(c.tx, c.ty, c.tz); controls.update();
      const target = editor.stopPose;
      if (Math.hypot(c.px - target.pos[0], c.py - target.pos[1], c.pz - target.pos[2]) < 0.001) flying.current = false;
    }
  });
  return null;
}

class Skip extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; } // one broken image must not take down the room
}

/** Two cushioned faces that meet at the edges. Vertices only move in depth, so the photo is never stretched. */
function Cloth({ front, back, width }: { front: string; back: string; width: number }) {
  const [a, b] = useTexture([front, back]);
  const { gl } = useThree();
  for (const t of [a, b]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = gl.capabilities.getMaxAnisotropy(); }
  const img = a.image as { width: number; height: number };
  const height = width * (img.height / img.width);
  const [fg, bg] = useMemo(() => [1, -1].map((side) => {
    const g = new THREE.PlaneGeometry(width, height, 40, 40);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / (width / 2), v = p.getY(i) / (height / 2);
      const body = Math.max(0, 1 - u * u) * Math.max(0, 1 - v ** 4);
      const folds = Math.sin(u * 11 + v * 2) * 0.006 * (1 - v) * body;
      p.setZ(i, side * 0.045 * Math.sqrt(body) + folds);
      if (side < 0) uv.setX(i, 1 - uv.getX(i));
    }
    g.computeVertexNormals();
    return g;
  }), [width, height]);
  const material = (map: THREE.Texture, side: THREE.Side) => (
    <meshStandardMaterial map={map} emissiveMap={map} emissive="#ffffff" emissiveIntensity={0.18} alphaTest={0.45} roughness={0.85}
      bumpMap={weave()} bumpScale={0.4} envMapIntensity={0.5} side={side} />
  );
  return (
    <group position-y={-height / 2}>
      <mesh geometry={fg} castShadow>{material(a, THREE.FrontSide)}</mesh>
      <mesh geometry={bg} castShadow>{material(b, THREE.BackSide)}</mesh>
    </group>
  );
}

function Garment({ doc, item, x, selected, turns, spinMs, onSelect }:
  { doc: any; item: any; x: number; selected: boolean; turns: number; spinMs: number; onSelect: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const { placement: p, product } = item;
  const front = fileUrl(doc, product.front_media_id)!, back = fileUrl(doc, product.back_media_id) ?? front;
  const base = (+p.rotation_y * Math.PI) / 180;
  useEffect(() => {
    if (ref.current) gsap.to(ref.current.rotation, { y: base + (selected ? turns * Math.PI : 0), duration: (spinMs / 1000) * Math.max(1, Math.min(2, turns % 2 === 0 && turns ? 1.6 : 1)), ease: "power3.inOut" });
  }, [turns, selected, base, spinMs]);
  const flat = p.display !== "hanging";
  const scale = +p.scale * (hover || selected ? 1.05 : 1);
  return (
    <group position={[x + +p.offset_x, (flat ? 0.78 : 1.86) + +p.offset_y, (flat ? 0.45 : 0.22) + +p.offset_z]} rotation-x={flat ? -Math.PI / 2 : 0} scale={scale}>
      {!flat && (
        <group position-y={-0.03}>
          <mesh position-y={0.075} rotation-z={-0.6}><torusGeometry args={[0.035, 0.006, 8, 24, 4.4]} /><meshStandardMaterial color="#cfa15c" metalness={0.9} roughness={0.25} /></mesh>
          <RoundedBox args={[0.34, 0.022, 0.022]} radius={0.01}><meshStandardMaterial color="#6b3a22" roughness={0.4} /></RoundedBox>
        </group>
      )}
      <group ref={ref} rotation-y={base}
        onClick={(e) => { e.stopPropagation(); if (e.delta < 6) onSelect(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}>
        <Skip><Suspense fallback={null}><Cloth front={front} back={back} width={flat ? 0.55 : 0.78} /></Suspense></Skip>
      </group>
    </group>
  );
}

function Picture({ url, width }: { url: string; width: number }) {
  const t = useTexture(url);
  t.colorSpace = THREE.SRGBColorSpace;
  const img = t.image as { width: number; height: number };
  const h = Math.min(0.5, width * (img.height / img.width));
  return <mesh><planeGeometry args={[h * (img.width / img.height), h]} /><meshBasicMaterial map={t} transparent /></mesh>;
}

function Uploaded({ url, repeat, children }: { url: string; repeat: [number, number]; children: (t: THREE.Texture) => React.ReactNode }) {
  const source = useTexture(url);
  const map = useMemo(() => { const t = source.clone(); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.needsUpdate = true; return t; }, [source, repeat[0], repeat[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{children(map)}</>;
}
/** Uses the admin's texture when one is uploaded, the drawn one otherwise. */
function Surface({ doc, id, fallback, repeat, rough = 0.6, coat = 0 }: { doc: any; id?: string; fallback: THREE.Texture; repeat: [number, number]; rough?: number; coat?: number }) {
  const url = fileUrl(doc, id);
  const mat = (map: THREE.Texture) => coat ? <meshPhysicalMaterial map={map} roughness={rough} clearcoat={coat} clearcoatRoughness={0.25} /> : <meshStandardMaterial map={map} roughness={rough} />;
  if (!url) return mat(fallback);
  return <Skip><Suspense fallback={mat(fallback)}><Uploaded url={url} repeat={repeat}>{mat}</Uploaded></Suspense></Skip>;
}
function Wood({ doc, env, at, size, soft = 0.012 }: { doc: any; env: any; at: Vec; size: Vec; soft?: number }) {
  return (
    <RoundedBox position={at} args={size} radius={soft} castShadow receiveShadow>
      <Surface doc={doc} id={env.wood_media_id} fallback={wood(env.wood_color)} repeat={[1, 1]} rough={env.look?.wood_roughness ?? 0.38} coat={0.6} />
    </RoundedBox>
  );
}
const Glow = ({ at, size }: { at: Vec; size: Vec }) => (
  <mesh position={at}><boxGeometry args={size} /><meshBasicMaterial color="#ffe6c8" toneMapped={false} /></mesh>
);

function Bay({ doc, env, bay, sel, turns, spinMs, onSelect, highlight }:
  { doc: any; env: any; bay: any; sel?: string; turns: number; spinMs: number; onSelect: (placement: string) => void; highlight?: boolean }) {
  const w = +bay.width, items = itemsOf(doc, bay.id);
  const image = fileUrl(doc, bay.image_media_id);
  const wall = <Surface doc={doc} id={env.wall_media_id} fallback={plaster(env.wall_color, [1, 1])} repeat={[1, 1]} rough={0.95} />;
  return (
    <group position={[+bay.pos_x, +bay.pos_y, +bay.pos_z]} rotation-y={(+bay.rotation_y * Math.PI) / 180}>
      {highlight && <mesh position={[0, 0.02, 0.45]} rotation-x={-Math.PI / 2}><planeGeometry args={[w + 0.4, 1]} /><meshBasicMaterial color="#2fd08f" transparent opacity={0.45} /></mesh>}
      {bay.template === "table" ? (
        <>
          <Wood doc={doc} env={env} at={[0, 0.7, 0.45]} size={[w, 0.08, 0.85]} />
          {[-1, 1].map((s) => <Wood key={s} doc={doc} env={env} at={[s * (w / 2 - 0.1), 0.34, 0.45]} size={[0.1, 0.66, 0.7]} />)}
        </>
      ) : (
        <>
          <mesh position={[0, 1.35, 0]} receiveShadow onClick={(e) => e.delta < 6 && onSelect("")}><boxGeometry args={[w, 2.5, 0.05]} />{wall}</mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <Wood doc={doc} env={env} at={[s * (w / 2 + 0.1), 1.35, 0.22]} size={[0.2, 2.72, 0.5]} soft={0.02} />
              <Wood doc={doc} env={env} at={[s * (w / 2 - 0.015), 1.35, 0.1]} size={[0.035, 2.45, 0.22]} />
              <Glow at={[s * (w / 2 - 0.045), 1.35, 0.045]} size={[0.022, 2.36, 0.012]} />
            </group>
          ))}
          <Wood doc={doc} env={env} at={[0, 2.68, 0.22]} size={[w + 0.4, 0.2, 0.52]} soft={0.02} />
          <Wood doc={doc} env={env} at={[0, 0.09, 0.22]} size={[w, 0.18, 0.5]} soft={0.02} />
          <Wood doc={doc} env={env} at={[0, 2.32, 0.17]} size={[w, 0.035, 0.34]} />
          <Glow at={[0, 2.295, 0.3]} size={[w - 0.16, 0.008, 0.02]} />
          {bay.template === "rail" && (
            <group position={[0, 1.9, 0.22]}>
              <mesh rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[0.016, 0.016, w - 0.08, 20]} /><meshStandardMaterial color="#d3a45e" metalness={1} roughness={0.22} /></mesh>
              {[-1, 1].map((s) => <mesh key={s} position={[s * (w / 2 - 0.16), 0, -0.11]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.01, 0.01, 0.22, 10]} /><meshStandardMaterial color="#d3a45e" metalness={1} roughness={0.25} /></mesh>)}
            </group>
          )}
        </>
      )}
      {image && <group position={[0, 2.5, 0.3]}><Skip><Suspense fallback={null}><Picture url={image} width={w * 0.6} /></Suspense></Skip></group>}
      {items.map((item: any, i: number) => (
        <Garment key={item.placement.id} doc={doc} item={item} x={((i - (items.length - 1) / 2) * w) / Math.max(items.length, 2)}
          selected={sel === item.placement.id} turns={turns} spinMs={spinMs} onSelect={() => onSelect(item.placement.id)} />
      ))}
    </group>
  );
}

function CentreTable({ doc, env }: { doc: any; env: any }) {
  const z = -env.room_depth / 2 + 2.4;
  return (
    <group position={[0, 0, z]}>
      <Wood doc={doc} env={env} at={[0, 0.72, 0]} size={[2.3, 0.07, 0.95]} soft={0.025} />
      <RoundedBox position={[0, 0.36, 0]} args={[1.9, 0.64, 0.6]} radius={0.04} castShadow receiveShadow><meshPhysicalMaterial map={stone(env.floor_color, [1, 1])} roughness={0.25} clearcoat={0.5} /></RoundedBox>
      <mesh position={[0, 0.03, 0]}><boxGeometry args={[1.8, 0.02, 0.5]} /><meshBasicMaterial color="#ffe2bd" toneMapped={false} /></mesh>
      {["#1d1b1a", "#14392c", "#e8e0d5"].map((c, i) => (
        <group key={c} position={[-0.72 + i * 0.72, 0.775, 0]}>
          {Array.from({ length: 3 - (i % 2) }, (_, n) => (
            <RoundedBox key={n} position={[n * 0.012, n * 0.052, 0]} rotation-y={(n - 1) * 0.04} args={[0.46, 0.048, 0.58]} radius={0.02} castShadow>
              <meshStandardMaterial color={c} roughness={0.95} bumpMap={weave()} bumpScale={0.8} />
            </RoundedBox>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Arched end wall with the logo, as in the reference. */
function ArchWall({ doc, env }: { doc: any; env: any }) {
  const logo = fileUrl(doc, doc.settings.logo_dark_id ?? doc.settings.logo_light_id);
  const text = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 256;
    const g = c.getContext("2d")!; g.fillStyle = "#23140f"; g.textAlign = "center";
    g.font = "64px serif"; g.fillText("✦", 512, 80); g.font = "600 110px sans-serif"; g.fillText(doc.settings.site_name, 512, 210);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, [doc.settings.site_name]);
  const arch = useMemo(() => {
    const s = new THREE.Shape(); s.moveTo(-1.3, 0); s.lineTo(-1.3, 2); s.absarc(0, 2, 1.3, Math.PI, 0, true); s.lineTo(1.3, 0); return s;
  }, []);
  return (
    <group position={[0, 0, -env.room_depth / 2 + 0.05]}>
      <mesh><shapeGeometry args={[arch]} /><meshStandardMaterial color="#f8efe6" emissive="#ffe8d2" emissiveIntensity={0.25} /></mesh>
      <group position={[0, 2.35, 0.02]}>
        {logo ? <Skip><Suspense fallback={null}><Picture url={logo} width={1.6} /></Suspense></Skip>
          : <mesh><planeGeometry args={[2, 0.5]} /><meshBasicMaterial map={text} transparent /></mesh>}
      </group>
    </group>
  );
}

function Room({ doc, env, high, lite }: { doc: any; env: any; high: boolean; lite: boolean }) {
  const w = +env.room_width + 0.6, d = +env.room_depth, h = +env.room_height;
  const lights = doc.lights.filter((l: any) => l.environment_id === env.id && l.is_enabled !== false);
  const reflect = +(env.look?.reflect ?? 0.55), strength = +(env.look?.light ?? 1);
  const wall = <Surface doc={doc} id={env.wall_media_id} fallback={plaster(env.wall_color)} repeat={[3, 2]} rough={0.95} />;
  const floorMap = stone(env.floor_color, [Math.round(w / 1.5), Math.round(d / 1.5)]);
  const floorUrl = fileUrl(doc, env.floor_media_id);
  const floor = (map: THREE.Texture) => high && reflect > 0
    ? <MeshReflectorMaterial map={map} resolution={512} blur={[300, 80]} mixBlur={1} mixStrength={reflect * 1.6} mirror={reflect * 0.5} roughness={0.55} depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.2} />
    : <meshPhysicalMaterial map={map} roughness={0.3} clearcoat={0.4} />;
  return (
    <>
      <color attach="background" args={[env.wall_color]} />
      {!lite && <Environment frames={1} resolution={128}>
        <Lightformer position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[2, 12, 1]} intensity={1.6} color="#fff0dd" />
        <Lightformer position={[-5, 1.5, 0]} rotation-y={Math.PI / 2} scale={[12, 1, 1]} intensity={0.7} color="#ffd9b0" />
        <Lightformer position={[5, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[12, 1, 1]} intensity={0.7} color="#ffd9b0" />
      </Environment>}
      <ambientLight intensity={(lights.length ? 0.15 : lite ? 0.8 : 0.35) * strength} color="#fff1e4" />
      {!lights.length && (
        <>
          <hemisphereLight args={["#fff4e6", "#6d4032", 0.55 * strength]} />
          <directionalLight position={[2, h + 1, 5]} intensity={1.15 * strength} color="#ffe6cf" castShadow shadow-mapSize={high ? [2048, 2048] : [1024, 1024]} shadow-bias={-0.0004} shadow-radius={6}
            shadow-camera-left={-w} shadow-camera-right={w} shadow-camera-top={d / 2} shadow-camera-bottom={-d / 2} />
          {!lite && [0.3, -0.05, -0.38].map((f) => <pointLight key={f} position={[0, h - 0.35, d * f]} intensity={3.2 * strength} distance={7} color="#ffdcb8" />)}
        </>
      )}
      {lights.map((l: any) => {
        const p = { position: [+l.pos_x, +l.pos_y, +l.pos_z] as Vec, color: l.color, intensity: +l.intensity * strength };
        if (l.type === "directional") return <directionalLight key={l.id} {...p} castShadow={l.cast_shadow} shadow-bias={-0.0004} />;
        if (l.type === "spot") return <spotLight key={l.id} {...p} angle={0.7} penumbra={0.8} castShadow={l.cast_shadow} />;
        if (l.type === "point") return <pointLight key={l.id} {...p} castShadow={l.cast_shadow} />;
        if (l.type === "hemisphere") return <hemisphereLight key={l.id} args={[l.color, env.floor_color, p.intensity]} />;
        return <ambientLight key={l.id} color={l.color} intensity={p.intensity} />;
      })}
      <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[w, d]} />
        {floorUrl ? <Skip><Suspense fallback={floor(floorMap)}><Uploaded url={floorUrl} repeat={[Math.round(w / 1.5), Math.round(d / 1.5)]}>{floor}</Uploaded></Suspense></Skip> : floor(floorMap)}
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={h}><planeGeometry args={[w, d]} /><meshStandardMaterial color="#efe4d6" roughness={1} /></mesh>
      {[[0, -d / 2 - 0.05, w, 0.1], [-w / 2, 0, 0.1, d], [w / 2, 0, 0.1, d]].map(([x, z, sx, sz], i) => (
        <group key={i}>
          <mesh position={[x, h / 2, z]} receiveShadow><boxGeometry args={[sx, h, sz]} />{wall}</mesh>
          <Wood doc={doc} env={env} at={[x, 0.06, i ? z : z + 0.08]} size={[i ? 0.16 : sx, 0.12, i ? sz : 0.06]} />
        </group>
      ))}
      {[-1.6, 1.6].map((x) => <Glow key={x} at={[x, h - 0.012, 0]} size={[0.07, 0.012, d * 0.82]} />)}
      {[-0.32, -0.12, 0.08, 0.28].flatMap((f) => [-2.7, 2.7].map((x) => (
        <mesh key={`${x}${f}`} position={[x, h - 0.01, d * f]} rotation-x={Math.PI / 2}><circleGeometry args={[0.07, 20]} /><meshBasicMaterial color="#fff3e0" toneMapped={false} /></mesh>
      )))}
      <ArchWall doc={doc} env={env} />
      <CentreTable doc={doc} env={env} />
      {!lite && <ContactShadows position={[0, 0.006, 0]} scale={[w, d]} opacity={0.45} blur={2.2} far={1.4} resolution={high ? 1024 : 256} frames={1} />}
    </>
  );
}

function LoadingBar({ label }: { label: string }) {
  const { active, progress } = useProgress();
  return active ? <p role="status" className="sr-badge">{label} {Math.round(progress)}%</p> : null;
}

export type EditorProps = { editing: number; stopPose: Pose; pose: React.RefObject<Pose | null>; bay?: string;
  onBay: (id: string) => void; onBayMove: (id: string, x: number, z: number) => void };

function BayGizmo({ bay, onMove }: { bay: any; onMove: (x: number, z: number) => void }) {
  const [object, setObject] = useState<THREE.Group | null>(null);
  useFrame(({ camera, size }) => { // screen position of the X arrow, used by the browser test
    if (!object) return;
    const cam = camera as THREE.PerspectiveCamera;
    const scale = object.position.distanceTo(cam.position) * Math.min((1.9 * Math.tan((cam.fov * Math.PI) / 360)) / cam.zoom, 7) / 7;
    const at = (axis: THREE.Vector3, d: number) => { const v = object.position.clone().addScaledVector(axis, d).project(cam); return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height]; };
    const handle = (axis: THREE.Vector3) => ({ grab: at(axis, scale * 0.35), far: at(axis, scale * 0.35 + 0.3) });
    (window as any).__gizmo = { x: handle(new THREE.Vector3(1, 0, 0)), z: handle(new THREE.Vector3(0, 0, 1)) };
  });
  return (
    <>
      <group ref={setObject} position={[+bay.pos_x, 1.2, +bay.pos_z]} />
      {object && <TransformControls object={object} showY={false} onObjectChange={() => onMove(+object.position.x.toFixed(2), +object.position.z.toFixed(2))} />}
    </>
  );
}

export default function Scene(props: { doc: any; env: any; stop: Stop; sel?: string; turns: number; spinMs: number; instant: boolean;
  onSelect: (bay: string, placement: string) => void; onTouch: () => void; loading: string; paused?: boolean; skipped?: boolean; onSettled?: () => void; onArrive?: (id: string) => void;
  intro?: { ms: number; delay: number; color: string; dolly: number } | null; onIntroDone?: () => void; editor?: EditorProps }) {
  const { doc, env, editor } = props;
  const look = useRef<Look>({ yaw: 0, pitch: 0, zoom: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [start] = useState<Tier>(detectTier);
  const [tier, setTier] = useState<Tier>(start);
  const lite = start === "low", high = tier === "high", shadows = tier === "high";
  const [dpr, setDpr] = useState(() => (start === "low" ? Math.min(window.devicePixelRatio, 1) * 0.85 : Math.min(window.devicePixelRatio, start === "medium" ? 1.5 : 2)));
  // stop drawing when the canvas cannot be seen (fitting room, scrolled away)
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(true);
  useEffect(() => { const o = new IntersectionObserver(([e]) => setSeen(e.isIntersecting)); o.observe(box.current!); return () => o.disconnect(); }, []);
  const dollyFrom = props.intro?.dolly ?? 0;
  const [dolly, setDolly] = useState(dollyFrom);
  const playing = !!props.intro;
  useEffect(() => { // once the jacket has parted, glide in to the entrance view
    if (playing) return;
    if (props.skipped || !dolly) { setDolly(0); props.onSettled?.(); return; }
    const k = { v: dolly };
    const tween = gsap.to(k, { v: 0, duration: 1.8, ease: "power2.out", onUpdate: () => setDolly(k.v), onComplete: () => props.onSettled?.() });
    return () => { tween.kill(); };
  }, [playing, props.skipped]); // eslint-disable-line react-hooks/exhaustive-deps
  const spot = baysOf(doc, env);
  return (
    <div ref={box} data-quality={tier} data-paused={!seen || !!props.paused} className="absolute inset-0 touch-pan-y"
      onPointerDown={(e) => { drag.current = editor ? null : { x: e.clientX, y: e.clientY }; props.onTouch(); }}
      onPointerUp={() => { drag.current = null; }} onPointerLeave={() => { drag.current = null; }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        look.current.yaw = THREE.MathUtils.clamp(look.current.yaw + (e.clientX - drag.current.x) * 0.003, -0.8, 0.8);
        look.current.pitch = THREE.MathUtils.clamp(look.current.pitch + (e.clientY - drag.current.y) * 0.001, -0.2, 0.2);
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onWheel={(e) => { if (!editor) look.current.zoom = THREE.MathUtils.clamp(look.current.zoom + e.deltaY * 0.02, -20, 12); }}>
      <Canvas frameloop={seen && !props.paused ? "always" : "never"} shadows={start === "high" ? "soft" : false} dpr={dpr} camera={{ position: props.stop.pos, fov: props.stop.fov, near: 0.05 }} gl={{ antialias: !lite, powerPreference: "high-performance" }}
        onCreated={(s) => { s.gl.toneMappingExposure = +env.exposure; }}>
        <PerformanceMonitor onDecline={() => { setDpr((d) => Math.min(d, 1)); setTier((t) => (t === "high" ? "medium" : t)); }} />
        <Exposure value={+env.exposure} />
        {shadows && <SettledShadows on={[doc, props.sel, props.turns]} />}
        {editor && <OrbitControls makeDefault enableDamping={false} maxPolarAngle={Math.PI * 0.62} />}
        <Rig doc={doc} stop={props.stop} look={look} instant={props.instant} editor={editor} dolly={dolly} onArrive={props.onArrive} />
        <Room doc={doc} env={env} high={high} lite={lite} />
        {spot.map((b) => (
          <Bay key={b.id} doc={doc} env={env} bay={b} sel={props.sel} turns={props.turns} spinMs={props.spinMs} highlight={editor?.bay === b.id}
            onSelect={(p) => (editor ? editor.onBay(b.id) : p && props.onSelect(b.id, p))} />
        ))}
        {editor?.bay && spot.filter((b) => b.id === editor.bay).map((b) => <BayGizmo key={b.id} bay={b} onMove={(x, z) => editor.onBayMove(b.id, x, z)} />)}
        {props.intro && <Intro3D ms={props.intro.ms} delay={props.intro.delay} color={props.intro.color} label={doc.settings.site_name} detail={start === "high" ? 1 : 0.6} onDone={props.onIntroDone!} />}
      </Canvas>
      <LoadingBar label={props.loading} />
    </div>
  );
}

function Exposure({ value }: { value: number }) {
  const { gl } = useThree();
  gl.toneMappingExposure = value;
  return null;
}

function detectTier(): Tier {
  const q = new URLSearchParams(location.search);
  if (q.has("lite")) return "low";
  if (q.has("hq")) return "high";
  const gl = document.createElement("canvas").getContext("webgl2");
  const info = gl?.getExtension("WEBGL_debug_renderer_info");
  const nav = navigator as any;
  return qualityTier({ software: !!info && /swiftshader|llvmpipe|software/i.test(String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL))),
    touch: matchMedia("(pointer: coarse)").matches, width: innerWidth, memory: nav.deviceMemory, cores: nav.hardwareConcurrency, saveData: nav.connection?.saveData });
}
/** Shadow maps are redrawn only while something is changing, then frozen. */
function SettledShadows({ on }: { on: unknown[] }) {
  const left = useRef(90);
  useEffect(() => { left.current = 90; }, on); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ gl }) => { gl.shadowMap.autoUpdate = false; if (left.current > 0) { left.current--; gl.shadowMap.needsUpdate = true; } });
  return null;
}
