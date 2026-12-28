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

export default function ModelViewer() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [mode, setMode] = useState<"rotate" | "pan">("rotate");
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

        // 3. Build meshes (STEP is Z-up, three.js is Y-up)
        const model = new THREE.Group();
        for (const m of result.meshes as any[]) {
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.Float32BufferAttribute(m.attributes.position.array, 3));
          if (m.attributes.normal) {
            g.setAttribute("normal", new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
          }
          g.setIndex(new THREE.BufferAttribute(Uint32Array.from(m.index.array), 1));
          if (!m.attributes.normal) g.computeVertexNormals();
          const mat = new THREE.MeshStandardMaterial({
            metalness: 0.25,
            roughness: 0.5,
            side: THREE.DoubleSide,
          });
          if (m.color) mat.color.setRGB(m.color[0], m.color[1], m.color[2], THREE.SRGBColorSpace);
          else mat.color.set(0x9fb4c8);
          model.add(new THREE.Mesh(g, mat));
        }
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
        {status === "ready" && (
          <p className="viewer-hint">
            Drag to rotate · right-drag or two fingers to pan · scroll to zoom · the view resets after 15 s
          </p>
        )}
      </div>
    </div>
  );
}
