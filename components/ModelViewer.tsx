"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Interactive 3D viewer for the test rig (STEP file in /public/models).
 *
 * - Left-drag rotates, right-drag (or two fingers, or the "Pan" button) pans, scroll/pinch zooms.
 * - 15 seconds after the last interaction the camera glides back to the saved home view.
 * - The STEP file is read in the browser by OpenCascade (occt-import-js, WebAssembly), so
 *   there is no conversion step: replace public/models/thermaltwin-loop.step to update the model.
 * - Loading starts when the viewer scrolls into view, so it never slows the top of the page.
 */

const MODEL_URL = "/models/thermaltwin-loop.step";
const RESET_AFTER_MS = 15000; // idle time before the view snaps back home
const RESET_GLIDE_MS = 1200; // how long the glide back takes

const OCCT_LOCAL = "/vendor/occt-import-js.js"; // copied from node_modules on install (scripts/copy-occt.mjs)
const OCCT_CDN = "https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/occt-import-js.js";

type Status = "idle" | "loading" | "ready" | "error";

/* eslint-disable @typescript-eslint/no-explicit-any */
function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      s.remove();
      reject(new Error("Could not load " + src));
    };
    document.head.appendChild(s);
  });
}

// Try the copy hosted with the site first; if either file is missing, use the CDN copy.
async function loadOcct(): Promise<any> {
  const w = window as any;
  for (const src of [OCCT_LOCAL, OCCT_CDN]) {
    try {
      await loadScript(src);
      const base = src.replace(/[^/]+$/, "");
      return await w.occtimportjs({ locateFile: (name: string) => base + name });
    } catch (e) {
      console.warn("occt-import-js: falling back after", e);
    }
  }
  throw new Error("Could not load the STEP reader");
}


/* ---------- Water flow: colours, path tracing and shader ---------- */

// One solid colour per stage of the loop, in flow order (Tube 3a/3b/3c share a colour, as do 4a/4b/4c).
const PATHS: { id: string; color: string; label: string }[] = [
  { id: "1", color: "#2f7bff", label: "Reservoir → pump" },
  { id: "2", color: "#00c8ff", label: "Pump → supply manifold" },
  { id: "3", color: "#22d67a", label: "Supply manifold → water blocks" },
  { id: "4", color: "#ffb020", label: "Water blocks → return manifold" },
  { id: "5", color: "#ff5a3c", label: "Return manifold → radiator" },
  { id: "6", color: "#a064ff", label: "Radiator → reservoir" },
];

const PART_WORDS: [RegExp, RegExp][] = [
  [/reservoir/i, /reservoir/i],
  [/pump/i, /pump/i],
  [/manifold/i, /manifold/i],
  [/block/i, /water\s*block|block/i],
  [/radiator/i, /radiator/i],
];
const partMatcher = (text: string) => PART_WORDS.find(([w]) => w.test(text))?.[1] ?? null;

// Water-flow uniforms shared by every tube
const FLOW = { uTime: { value: 0 }, uPeriod: { value: 1 } };

function flowMaterial(THREE: any, color: string) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.14,
    metalness: 0.05,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (sh: any) => {
    sh.uniforms.uTime = FLOW.uTime;
    sh.uniforms.uPeriod = FLOW.uPeriod;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aFlow;\nvarying float vFlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlow = aFlow;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vFlow;\nuniform float uTime;\nuniform float uPeriod;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float fl = fract(vFlow / uPeriod - uTime * 0.55);
        float band = smoothstep(0.0, 0.12, fl) * (1.0 - smoothstep(0.30, 0.46, fl));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), band * 0.5);`
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * band * 0.35;"
      );
  };
  return mat;
}

// Distance travelled along a tube's surface from one end, used to move the water bands along bends.
function buildGraph(pos: ArrayLike<number>, idx: ArrayLike<number>) {
  const n = pos.length / 3;
  const ids = new Map<string, number>();
  const w = new Int32Array(n);
  const wp: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    const key = Math.round(x * 1e3) + "," + Math.round(y * 1e3) + "," + Math.round(z * 1e3);
    let id = ids.get(key);
    if (id === undefined) {
      id = wp.length / 3;
      ids.set(key, id);
      wp.push(x, y, z);
    }
    w[i] = id;
  }
  const m = wp.length / 3;
  const adj: number[][] = Array.from({ length: m }, () => []);
  const link = (a: number, b: number) => {
    if (a !== b) {
      adj[a].push(b);
      adj[b].push(a);
    }
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = w[idx[t]], b = w[idx[t + 1]], c = w[idx[t + 2]];
    link(a, b);
    link(b, c);
    link(c, a);
  }
  return { w, wp, adj, m };
}

function dijkstra(g: ReturnType<typeof buildGraph>, src: number): Float64Array {
  const { wp, adj, m } = g;
  const dist = new Float64Array(m).fill(Infinity);
  dist[src] = 0;
  // binary min-heap of [distance, node]
  const hd: number[] = [0];
  const hn: number[] = [src];
  const swap = (i: number, j: number) => {
    [hd[i], hd[j]] = [hd[j], hd[i]];
    [hn[i], hn[j]] = [hn[j], hn[i]];
  };
  while (hd.length) {
    const d = hd[0], u = hn[0];
    const ld = hd.pop() as number, ln = hn.pop() as number;
    if (hd.length) {
      hd[0] = ld;
      hn[0] = ln;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let s = i;
        if (l < hd.length && hd[l] < hd[s]) s = l;
        if (r < hd.length && hd[r] < hd[s]) s = r;
        if (s === i) break;
        swap(i, s);
        i = s;
      }
    }
    if (d > dist[u]) continue;
    for (const v of adj[u]) {
      const dx = wp[3 * u] - wp[3 * v], dy = wp[3 * u + 1] - wp[3 * v + 1], dz = wp[3 * u + 2] - wp[3 * v + 2];
      const nd = d + Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (nd < dist[v]) {
        dist[v] = nd;
        hd.push(nd);
        hn.push(v);
        let i = hd.length - 1;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (hd[p] <= hd[i]) break;
          swap(i, p);
          i = p;
        }
      }
    }
  }
  return dist;
}

const farthest = (d: Float64Array) => {
  let best = 0, bd = -1;
  for (let i = 0; i < d.length; i++) if (isFinite(d[i]) && d[i] > bd) { bd = d[i]; best = i; }
  return best;
};

/** Per-vertex distance from the tube's upstream end, so the water bands travel in the direction of flow. */
function flowAttribute(
  THREE: any,
  pos: ArrayLike<number>,
  idx: ArrayLike<number>,
  from: RegExp | null,
  to: RegExp | null,
  anchors: { name: string; box: any }[]
): Float32Array {
  const g = buildGraph(pos, idx);
  const a = farthest(dijkstra(g, 0)); // one end of the tube
  const da = dijkstra(g, a);
  const b = farthest(da); // the other end
  const near = (re: RegExp | null, v: number) => {
    if (!re) return Infinity;
    const p = new THREE.Vector3(g.wp[3 * v], g.wp[3 * v + 1], g.wp[3 * v + 2]);
    let best = Infinity;
    for (const an of anchors) if (re.test(an.name)) best = Math.min(best, an.box.distanceToPoint(p));
    return best;
  };
  const startIsA = near(from, a) + near(to, b) <= near(from, b) + near(to, a);
  const ds = startIsA ? da : dijkstra(g, b);
  const out = new Float32Array(pos.length / 3);
  for (let i = 0; i < out.length; i++) {
    const d = ds[g.w[i]];
    out[i] = isFinite(d) ? d : 0;
  }
  return out;
}

export default function ModelViewer() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [mode, setMode] = useState<"rotate" | "pan">("rotate");
  const [hasPaths, setHasPaths] = useState(false);
  const api = useRef<{ reset: () => void; setMode: (m: "rotate" | "pan") => void } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let started = false;
    let cleanup = () => {};

    async function start() {
      if (started || !host) return;
      started = true;
      setStatus("loading");
      try {
        const THREE: any = await import("three");
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
        const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");

        // 1. Read the STEP file
        const [occt, buf] = await Promise.all([
          loadOcct(),
          fetch(MODEL_URL).then((r) => {
            if (!r.ok) throw new Error("Model file not found");
            return r.arrayBuffer();
          }),
        ]);
        if (disposed) return;
        // Give the browser one frame to paint the loading state before the heavy parse.
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        const result = occt.ReadStepFile(new Uint8Array(buf), {
          linearUnit: "millimeter",
          linearDeflectionType: "bounding_box_ratio",
          linearDeflection: 0.0015,
          angularDeflection: 0.4,
        });
        if (!result?.success) throw new Error("Could not read the STEP file");
        if (disposed) return;

        // 2. Scene
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x000000, 0);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        const canvas: HTMLCanvasElement = renderer.domElement;
        canvas.className = "viewer-canvas";
        host.appendChild(canvas);

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        const key = new THREE.DirectionalLight(0xffffff, 1.6);
        key.position.set(3, 5, 4);
        scene.add(key);
        scene.add(new THREE.HemisphereLight(0xcfefff, 0x0a1f2a, 0.6));

        // 3. Build meshes (STEP is Z-up, three.js is Y-up).
        //    Tubes get a solid colour per stage and an animated water flow; everything else keeps its CAD colour.
        const model = new THREE.Group();
        const tubes: { g: any; m: any; id: string; label: string }[] = [];
        const anchors: { name: string; box: any }[] = [];
        for (const m of result.meshes as any[]) {
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.Float32BufferAttribute(m.attributes.position.array, 3));
          if (m.attributes.normal) {
            g.setAttribute("normal", new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
          }
          g.setIndex(new THREE.BufferAttribute(Uint32Array.from(m.index.array), 1));
          if (!m.attributes.normal) g.computeVertexNormals();
          const name: string = String(m.name || "");
          const tube = /^\s*tube\s*(\d+)/i.exec(name);
          if (tube && PATHS.some((p) => p.id === tube[1])) {
            tubes.push({ g, m, id: tube[1], label: name });
            continue;
          }
          g.computeBoundingBox();
          if (name) anchors.push({ name, box: g.boundingBox.clone() });
          const mat = new THREE.MeshStandardMaterial({
            metalness: 0.25,
            roughness: 0.5,
            side: THREE.DoubleSide,
          });
          if (m.color) mat.color.setRGB(m.color[0], m.color[1], m.color[2], THREE.SRGBColorSpace);
          else mat.color.set(0x9fb4c8);
          model.add(new THREE.Mesh(g, mat));
        }
        for (const t of tubes) {
          try {
            const sides = /:\s*(.+?)\s+to\s+(.+)$/i.exec(t.label);
            const flow = flowAttribute(
              THREE,
              t.m.attributes.position.array,
              t.m.index.array,
              sides ? partMatcher(sides[1]) : null,
              sides ? partMatcher(sides[2]) : null,
              anchors
            );
            t.g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 1));
          } catch (e) {
            console.warn("Could not trace flow for", t.label, e);
            t.g.setAttribute("aFlow", new THREE.Float32BufferAttribute(new Float32Array(t.m.attributes.position.array.length / 3), 1));
          }
          const color = (PATHS.find((p) => p.id === t.id) as { color: string }).color;
          model.add(new THREE.Mesh(t.g, flowMaterial(THREE, color)));
        }
        if (tubes.length) setHasPaths(true);
        model.rotation.x = -Math.PI / 2;
        const holder = new THREE.Group();
        holder.add(model);
        scene.add(holder);
        holder.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(holder);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        holder.position.sub(center); // model centred on the origin
        const radius = size.length() / 2;
        FLOW.uPeriod.value = radius * 0.09; // spacing of the water bands
        const slowFlow = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

        // Workplane under the model: a faint tinted sheet, a measured grid (round-number cells, in mm) and an outline
        const ice = new THREE.Color(
          getComputedStyle(document.documentElement).getPropertyValue("--ice").trim() || "#6fe0f2"
        );
        // Lines and sheet use the text colour (light on the dark stage, dark on the light one) so they always contrast with the background
        const ink = new THREE.Color(
          getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#e4f6fa"
        );
        const floorY = -size.y / 2;
        const footprint = Math.max(size.x, size.z) * 1.7;
        const raw = footprint / 16;
        const pow = Math.pow(10, Math.floor(Math.log10(raw)));
        const cell = [1, 2, 5, 10].map((k) => k * pow).find((c) => c >= raw) as number;
        const cells = Math.max(8, Math.ceil(footprint / cell / 2) * 2);
        const span = cells * cell;
        const sheet = new THREE.Mesh(
          new THREE.PlaneGeometry(span, span),
          new THREE.MeshBasicMaterial({
            color: ink,
            transparent: true,
            opacity: 0.12,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        sheet.rotation.x = -Math.PI / 2;
        sheet.position.y = floorY - radius * 0.002;
        const grid = new THREE.GridHelper(span, cells, ice, ink);
        grid.position.y = floorY - radius * 0.001;
        (grid.material as any).transparent = true;
        (grid.material as any).opacity = 0.55;
        (grid.material as any).depthWrite = false;
        const outline = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.PlaneGeometry(span, span)),
          new THREE.LineBasicMaterial({ color: ice })
        );
        outline.rotation.x = -Math.PI / 2;
        outline.position.y = floorY - radius * 0.001;
        const workplane = new THREE.Group();
        workplane.add(sheet, grid, outline);
        scene.add(workplane);

        // 4. Camera + controls, with a fixed home view
        const camera = new THREE.PerspectiveCamera(38, 1, radius / 100, radius * 40);
        const fitDist = radius / Math.sin((camera.fov * Math.PI) / 360) * 0.92;
        const homePos = new THREE.Vector3(0.9, 0.62, 1.0).normalize().multiplyScalar(fitDist);
        const homeTarget = new THREE.Vector3(0, 0, 0);
        camera.position.copy(homePos);

        const controls = new OrbitControls(camera, canvas);
        controls.target.copy(homeTarget);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.screenSpacePanning = true;
        controls.maxPolarAngle = Math.PI * 0.495; // stay above the workplane
        controls.minDistance = radius * 0.15;
        controls.maxDistance = radius * 6;
        controls.update();

        // 5. Idle -> glide back to the home view
        let idleTimer: number | undefined;
        let glide: { t0: number; fromP: any; fromT: any } | null = null;
        const startGlide = () => {
          glide = { t0: performance.now(), fromP: camera.position.clone(), fromT: controls.target.clone() };
        };
        const arm = () => {
          window.clearTimeout(idleTimer);
          idleTimer = window.setTimeout(startGlide, RESET_AFTER_MS);
        };
        controls.addEventListener("start", () => {
          glide = null;
          window.clearTimeout(idleTimer);
        });
        controls.addEventListener("end", arm);

        api.current = {
          reset: () => {
            window.clearTimeout(idleTimer);
            startGlide();
          },
          setMode: (m: "rotate" | "pan") => {
            controls.mouseButtons.LEFT = m === "pan" ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
            controls.touches.ONE = m === "pan" ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
          },
        };

        // 6. Size + render loop (paused while off-screen)
        const resize = () => {
          const w = host.clientWidth || 1;
          const h = host.clientHeight || 1;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(host);

        let visible = true;
        const vis = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: 0 });
        vis.observe(host);

        let raf = 0;
        const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        const tick = () => {
          raf = requestAnimationFrame(tick);
          if (!visible) return;
          if (glide) {
            const t = Math.min(1, (performance.now() - glide.t0) / RESET_GLIDE_MS);
            const k = ease(t);
            camera.position.lerpVectors(glide.fromP, homePos, k);
            controls.target.lerpVectors(glide.fromT, homeTarget, k);
            if (t >= 1) glide = null;
          }
          FLOW.uTime.value = (performance.now() / 1000) * (slowFlow ? 0.25 : 1);
          controls.update();
          renderer.render(scene, camera);
        };
        tick();
        setStatus("ready");

        cleanup = () => {
          cancelAnimationFrame(raf);
          window.clearTimeout(idleTimer);
          ro.disconnect();
          vis.disconnect();
          controls.dispose();
          pmrem.dispose();
          holder.traverse((o: any) => {
            if (o.isMesh) {
              o.geometry.dispose();
              o.material.dispose();
            }
          });
          workplane.traverse((o: any) => {
            o.geometry?.dispose();
            o.material?.dispose();
          });
          renderer.dispose();
          canvas.remove();
        };
        if (disposed) cleanup();
      } catch (err) {
        console.error("ThermalTwin 3D viewer:", err);
        if (!disposed) setStatus("error");
      }
    }

    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          io.disconnect();
          start();
        }
      },
      { rootMargin: "300px" }
    );
    io.observe(host);

    return () => {
      disposed = true;
      io.disconnect();
      cleanup();
    };
  }, []);

  const choose = (m: "rotate" | "pan") => {
    setMode(m);
    api.current?.setMode(m);
  };

  return (
    <div className="viewer-wrap">
      <div className="viewer" ref={hostRef} aria-label="Interactive 3D model of the ThermalTwin test rig">
        {status !== "ready" && (
          <div className="viewer-msg" role="status">
            {status === "error" ? (
              <>
                <b>The 3D model could not be loaded.</b>
                <small>Refresh the page, or check your connection.</small>
              </>
            ) : (
              <>
                <b>Loading 3D model…</b>
                <small>Reading the CAD file. This can take a few seconds.</small>
              </>
            )}
          </div>
        )}
        {status === "ready" && (
          <div className="viewer-bar">
            <div className="seg" role="group" aria-label="Drag action">
              <button type="button" aria-pressed={mode === "rotate"} onClick={() => choose("rotate")}>
                Rotate
              </button>
              <button type="button" aria-pressed={mode === "pan"} onClick={() => choose("pan")}>
                Pan
              </button>
            </div>
            <button type="button" className="reset" onClick={() => api.current?.reset()}>
              Reset view
            </button>
          </div>
        )}
        {status === "ready" && hasPaths && (
          <ul className="viewer-legend" aria-label="Coolant path colours">
            {PATHS.map((p) => (
              <li key={p.id}>
                <i style={{ background: p.color }} />
                {p.label}
              </li>
            ))}
          </ul>
        )}
        {status === "ready" && (
          <p className="viewer-hint">
            Drag to rotate · right-drag or two fingers to pan · scroll to zoom · bright bands show the water flowing · the view resets after 15 s
          </p>
        )}
      </div>
    </div>
  );
}
