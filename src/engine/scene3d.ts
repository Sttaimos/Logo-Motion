/**
 * Deterministic Three.js 3D Motion Engine (OBJ-05).
 * Projects live animated text/logo/calligram identities onto composite multi-part
 * PBR 3D stage objects using a shared pooled WebGLRenderer with RoomEnvironment
 * studio reflections and software-WebGL protection.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { StudioConfig } from './config';
import { Material3D, Mode3D, compute3DTransform } from './scene3dMath';

interface SharedGlRuntime {
  renderer: THREE.WebGLRenderer;
  envMap: THREE.Texture;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
}

let sharedRuntime: SharedGlRuntime | null = null;

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getSharedRuntime(): SharedGlRuntime | null {
  if (sharedRuntime) return sharedRuntime;
  try {
    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(1); // Match target canvas pixel grid 1:1 for deterministic export
    renderer.setClearColor(0x000000, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    sharedRuntime = {
      renderer,
      envMap: envTex,
      isSoftwareGl,
      maxAnisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    };
    return sharedRuntime;
  } catch {
    return null;
  }
}

function createSurfaceMaterial(
  kind: Material3D,
  map: THREE.CanvasTexture,
  baseHex: string,
  accentHex: string,
  doubleSided: boolean
): THREE.MeshPhysicalMaterial {
  const side = doubleSided ? THREE.DoubleSide : THREE.FrontSide;
  const accentColor = new THREE.Color(accentHex);

  switch (kind) {
    case 'chrome':
      return new THREE.MeshPhysicalMaterial({
        map,
        color: new THREE.Color('#ffffff'),
        emissive: accentColor,
        emissiveMap: map,
        emissiveIntensity: 0.42,
        metalness: 0.88,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.35,
        side,
      });

    case 'neon':
      return new THREE.MeshPhysicalMaterial({
        map,
        color: new THREE.Color('#e6e6e6'),
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: map,
        emissiveIntensity: 1.18,
        metalness: 0.25,
        roughness: 0.3,
        clearcoat: 0.5,
        envMapIntensity: 0.7,
        side,
      });

    case 'glass':
      return new THREE.MeshPhysicalMaterial({
        map,
        color: new THREE.Color('#ffffff'),
        emissive: accentColor,
        emissiveMap: map,
        emissiveIntensity: 0.58,
        metalness: 0.12,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        ior: 1.55,
        reflectivity: 1.0,
        transparent: true,
        opacity: 0.84,
        envMapIntensity: 1.5,
        side,
      });

    case 'matte':
    default:
      return new THREE.MeshPhysicalMaterial({
        map,
        color: new THREE.Color('#ffffff').lerp(new THREE.Color(baseHex), 0.08),
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: map,
        emissiveIntensity: 0.32,
        metalness: 0.14,
        roughness: 0.56,
        envMapIntensity: 0.85,
        side,
      });
  }
}

function createTrimMaterial(accentHex: string, kind: Material3D): THREE.MeshPhysicalMaterial {
  // Varied roughness/metalness contrast against the hero identity surface
  const isMatte = kind === 'matte';
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(kind === 'neon' ? '#1c1f28' : '#b8c4d4').lerp(
      new THREE.Color(accentHex),
      kind === 'chrome' ? 0.22 : 0.35
    ),
    metalness: isMatte ? 0.78 : 0.94,
    roughness: isMatte ? 0.26 : 0.18,
    clearcoat: 0.8,
    envMapIntensity: 1.4,
  });
}

function createCoreMaterial(bgHex: string, accentHex: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(bgHex).lerp(new THREE.Color('#14161c'), 0.5),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.22,
    metalness: 0.45,
    roughness: 0.52,
  });
}

export class Scene3DPass {
  private runtime: SharedGlRuntime | null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rootGroup: THREE.Group;
  private accentGroup: THREE.Group;
  private texCanvas: HTMLCanvasElement;
  private texCtx: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private mode: Exclude<Mode3D, 'none'>;
  private repeatCount: number;
  private bgDarkHex: string;
  private accentHex: string;
  private stageW: number;
  private stageH: number;

  constructor(cfg: StudioConfig, width: number, height: number) {
    this.runtime = getSharedRuntime();
    this.mode = (cfg.mode_3d === 'none' ? 'sphere' : cfg.mode_3d) as Exclude<Mode3D, 'none'>;
    this.repeatCount = Math.max(1, Math.min(6, Math.round(cfg.repeat_3d ?? 2)));
    this.bgDarkHex = cfg.bg_a;
    this.accentHex = cfg.outline_color;
    this.stageW = width;
    this.stageH = height;

    this.scene = new THREE.Scene();
    if (this.runtime) {
      this.scene.environment = this.runtime.envMap;
    }

    this.camera = new THREE.PerspectiveCamera(36, width / Math.max(1, height), 0.1, 100);
    this.camera.position.set(0, 0.12, 5.85);
    this.camera.lookAt(0, 0, 0);

    // Balanced 3-point warm/cool studio lighting rig
    const hemi = new THREE.HemisphereLight(0xcbe0ff, 0x1e1828, 0.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dc, 2.1);
    key.position.set(4.5, 5.5, 6.0);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(new THREE.Color(cfg.bg_b).lerp(new THREE.Color('#6ee7ff'), 0.45), 1.35);
    rim.position.set(-5.0, -2.5, -4.0);
    this.scene.add(rim);

    // Power-of-2 dynamic CanvasTexture for crisp wrapped identity mapping
    const isWrapWide =
      this.mode === 'sphere' ||
      this.mode === 'cylinder' ||
      this.mode === 'torus' ||
      this.mode === 'ribbon';
    this.texCanvas = document.createElement('canvas');
    this.texCanvas.width = 1024;
    this.texCanvas.height = isWrapWide ? 512 : 1024;
    this.texCtx = this.texCanvas.getContext('2d', { willReadFrequently: true })!;

    this.texture = new THREE.CanvasTexture(this.texCanvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.wrapT = THREE.RepeatWrapping;
    if (this.runtime) {
      this.texture.anisotropy = this.runtime.maxAnisotropy;
    }

    this.rootGroup = new THREE.Group();
    this.accentGroup = new THREE.Group();
    this.scene.add(this.rootGroup);
    this.rootGroup.add(this.accentGroup);

    this.buildCompositeModel(cfg);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildCompositeModel(cfg: StudioConfig): void {
    const heroMat = this.trackMat(
      createSurfaceMaterial(
        cfg.material_3d,
        this.texture,
        cfg.bg_a,
        cfg.outline_color,
        this.mode === 'ribbon'
      )
    );
    const trimMat = this.trackMat(createTrimMaterial(cfg.outline_color, cfg.material_3d));
    const coreMat = this.trackMat(createCoreMaterial(cfg.bg_a, cfg.bg_b));

    switch (this.mode) {
      case 'sphere': {
        // 1. Primary wrapped globe
        const globe = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(1.22, 48, 36)), heroMat);
        this.rootGroup.add(globe);

        // 2. Polar brushed-metal caps
        const capGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.34, 0.12, 28));
        const northCap = new THREE.Mesh(capGeo, trimMat);
        northCap.position.y = 1.21;
        const southCap = new THREE.Mesh(capGeo, trimMat);
        southCap.position.y = -1.21;
        southCap.rotation.z = Math.PI;
        this.rootGroup.add(northCap, southCap);

        // 3. Tilted orbital metallic ring + 4 satellite nodes seated directly on the ring (XY plane)
        const orbitR = 1.52;
        const ring = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(orbitR, 0.032, 16, 72)), trimMat);
        ring.rotation.x = Math.PI * 0.42;
        this.accentGroup.add(ring);

        const nodeGeo = this.trackGeo(new THREE.OctahedronGeometry(0.08, 0));
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const node = new THREE.Mesh(nodeGeo, trimMat);
          node.position.set(Math.cos(a) * orbitR, Math.sin(a) * orbitR, 0);
          ring.add(node);
        }
        break;
      }

      case 'cube': {
        const size = 1.84;
        // 1. Core textured architectural cube
        const body = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(size, size, size)), heroMat);
        this.rootGroup.add(body);

        // 2. 12 dark-metallic edge rails + 8 chamfered corner brackets
        const half = size * 0.5 + 0.015;
        const railGeo = this.trackGeo(new THREE.BoxGeometry(size + 0.09, 0.065, 0.065));
        const railVGeo = this.trackGeo(new THREE.BoxGeometry(0.065, size + 0.09, 0.065));
        const railZGeo = this.trackGeo(new THREE.BoxGeometry(0.065, 0.065, size + 0.09));

        for (const s1 of [-1, 1]) {
          for (const s2 of [-1, 1]) {
            const rx = new THREE.Mesh(railGeo, trimMat);
            rx.position.set(0, s1 * half, s2 * half);
            const ry = new THREE.Mesh(railVGeo, trimMat);
            ry.position.set(s1 * half, 0, s2 * half);
            const rz = new THREE.Mesh(railZGeo, trimMat);
            rz.position.set(s1 * half, s2 * half, 0);
            this.rootGroup.add(rx, ry, rz);
          }
        }

        const cornerGeo = this.trackGeo(new THREE.BoxGeometry(0.15, 0.15, 0.15));
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            for (const sz of [-1, 1]) {
              const corner = new THREE.Mesh(cornerGeo, coreMat);
              corner.position.set(sx * half, sy * half, sz * half);
              this.rootGroup.add(corner);
            }
          }
        }
        break;
      }

      case 'cylinder': {
        // 1. Open wrapped identity drum
        const drum = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(1.06, 1.06, 2.05, 56, 1, true)),
          heroMat
        );
        this.rootGroup.add(drum);

        // 2. Top & bottom flanged brushed-metal caps
        const capGeo = this.trackGeo(new THREE.CylinderGeometry(1.13, 1.13, 0.14, 48));
        const topCap = new THREE.Mesh(capGeo, coreMat);
        topCap.position.y = 1.08;
        const botCap = new THREE.Mesh(capGeo, coreMat);
        botCap.position.y = -1.08;
        this.rootGroup.add(topCap, botCap);

        // 3. Twin chrome rim rings
        const rimGeo = this.trackGeo(new THREE.TorusGeometry(1.14, 0.036, 14, 64));
        const topRim = new THREE.Mesh(rimGeo, trimMat);
        topRim.rotation.x = Math.PI / 2;
        topRim.position.y = 1.02;
        const botRim = new THREE.Mesh(rimGeo, trimMat);
        botRim.rotation.x = Math.PI / 2;
        botRim.position.y = -1.02;
        this.rootGroup.add(topRim, botRim);
        break;
      }

      case 'torus': {
        // 1. Hero wrapped sculptural torus
        const torus = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(1.06, 0.44, 32, 72)),
          heroMat
        );
        this.rootGroup.add(torus);

        // 2. Concentric outer & inner brushed tracer rings
        const outerRing = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(1.66, 0.025, 14, 72)),
          trimMat
        );
        outerRing.rotation.x = Math.PI * 0.18;
        const innerRing = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(0.45, 0.022, 14, 48)),
          trimMat
        );
        innerRing.rotation.y = Math.PI * 0.25;
        this.accentGroup.add(outerRing, innerRing);
        break;
      }

      case 'ribbon': {
        // 1. Floating wrapped 3D stage banner ribbon
        const band = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(1.34, 1.34, 1.02, 64, 1, true)),
          heroMat
        );
        this.rootGroup.add(band);

        // 2. Twin metallic guide rails framing the ribbon
        const railGeo = this.trackGeo(new THREE.TorusGeometry(1.36, 0.028, 14, 72));
        const topRail = new THREE.Mesh(railGeo, trimMat);
        topRail.rotation.x = Math.PI / 2;
        topRail.position.y = 0.54;
        const botRail = new THREE.Mesh(railGeo, trimMat);
        botRail.rotation.x = Math.PI / 2;
        botRail.position.y = -0.54;
        this.rootGroup.add(topRail, botRail);

        // 3. Central sculptural floating core pillar
        const core = new THREE.Mesh(
          this.trackGeo(new THREE.OctahedronGeometry(0.54, 1)),
          coreMat
        );
        this.accentGroup.add(core);
        break;
      }

      case 'disc': {
        // 1. Heavy metallic outer body cylinder (rotated so faces point along Z)
        const body = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(1.32, 1.32, 0.22, 64)),
          coreMat
        );
        body.rotation.x = Math.PI / 2;
        this.rootGroup.add(body);

        // 2. Front & back illuminated identity face plates (slight Z offset prevents Z-fighting)
        const faceGeo = this.trackGeo(new THREE.CircleGeometry(1.24, 64));
        const frontFace = new THREE.Mesh(faceGeo, heroMat);
        frontFace.position.z = 0.116;
        const backFace = new THREE.Mesh(faceGeo, heroMat);
        backFace.position.z = -0.116;
        backFace.rotation.y = Math.PI;
        this.rootGroup.add(frontFace, backFace);

        // 3. Beveled outer bezel & recessed inner perimeter rings (keeps center text unobstructed)
        const bezelGeo = this.trackGeo(new THREE.TorusGeometry(1.3, 0.055, 16, 72));
        const bezel = new THREE.Mesh(bezelGeo, trimMat);
        const innerRimGeo = this.trackGeo(new THREE.TorusGeometry(1.08, 0.016, 12, 64));
        const frontRim = new THREE.Mesh(innerRimGeo, trimMat);
        frontRim.position.z = 0.122;
        const backRim = new THREE.Mesh(innerRimGeo, trimMat);
        backRim.position.z = -0.122;
        this.rootGroup.add(bezel, frontRim, backRim);
        break;
      }

      case 'monolith': {
        // 1. Sculpted dark chassis slab
        const slab = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(2.42, 1.48, 0.28)),
          coreMat
        );
        this.rootGroup.add(slab);

        // 2. Front & back display plates carrying the live identity
        const plateGeo = this.trackGeo(new THREE.PlaneGeometry(2.26, 1.32));
        const frontPlate = new THREE.Mesh(plateGeo, heroMat);
        frontPlate.position.z = 0.146;
        const backPlate = new THREE.Mesh(plateGeo, heroMat);
        backPlate.position.z = -0.146;
        backPlate.rotation.y = Math.PI;
        this.rootGroup.add(frontPlate, backPlate);

        // 3. Outer brushed-metal chassis frame rails
        const hBarGeo = this.trackGeo(new THREE.BoxGeometry(2.5, 0.075, 0.33));
        const vBarGeo = this.trackGeo(new THREE.BoxGeometry(0.075, 1.56, 0.33));
        const topBar = new THREE.Mesh(hBarGeo, trimMat);
        topBar.position.y = 0.75;
        const botBar = new THREE.Mesh(hBarGeo, trimMat);
        botBar.position.y = -0.75;
        const leftBar = new THREE.Mesh(vBarGeo, trimMat);
        leftBar.position.x = -1.22;
        const rightBar = new THREE.Mesh(vBarGeo, trimMat);
        rightBar.position.x = 1.22;
        this.rootGroup.add(topBar, botBar, leftBar, rightBar);
        break;
      }
    }
  }

  /**
   * Paint the live animated Stage 1 identity canvas onto our power-of-2 WebGL CanvasTexture.
   */
  private updateIdentityTexture(subjectCanvas: HTMLCanvasElement, cfg: StudioConfig): void {
    const tw = this.texCanvas.width;
    const th = this.texCanvas.height;
    const tctx = this.texCtx;

    // Rich dark studio surface base so metallic/neon letters pop with crisp contrast
    const grad = tctx.createLinearGradient(0, 0, tw, th);
    grad.addColorStop(0, this.bgDarkHex);
    grad.addColorStop(0.5, '#121319');
    grad.addColorStop(1, this.bgDarkHex);
    tctx.fillStyle = grad;
    tctx.fillRect(0, 0, tw, th);

    // Subtle horizontal scan/brushed lines for tactile surface realism
    tctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = 0; y < th; y += 8) {
      tctx.fillRect(0, y, tw, 1);
    }

    const sw = Math.max(1, subjectCanvas.width);
    const sh = Math.max(1, subjectCanvas.height);

    if (
      this.mode === 'cube' ||
      this.mode === 'disc' ||
      this.mode === 'monolith'
    ) {
      // Single centered crisp projection per planar face
      const margin = this.mode === 'disc' ? 0.72 : 0.84;
      const fit = Math.min((tw * margin) / sw, (th * margin) / sh);
      const dw = sw * fit;
      const dh = sh * fit;
      tctx.drawImage(subjectCanvas, (tw - dw) / 2, (th - dh) / 2, dw, dh);
    } else {
      // Seamless tiled wrap around spheres, cylinders, toruses, and ribbons
      const cols = this.repeatCount;
      const rows = this.mode === 'ribbon' ? 1 : Math.max(1, Math.min(4, Math.ceil(this.repeatCount * 0.75)));
      const cellW = tw / cols;
      const cellH = th / rows;
      const pad = this.mode === 'ribbon' ? 0.84 : 0.78;
      const fit = Math.min((cellW * pad) / sw, (cellH * pad) / sh);
      const dw = sw * fit;
      const dh = sh * fit;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = (c + 0.5) * cellW;
          const cy = (r + 0.5) * cellH;
          tctx.drawImage(subjectCanvas, cx - dw / 2, cy - dh / 2, dw, dh);
        }
      }
    }

    // Subtle metallic border accent line on planar faces
    if (this.mode === 'cube') {
      tctx.strokeStyle = cfg.outline_color;
      tctx.globalAlpha = 0.22;
      tctx.lineWidth = 10;
      tctx.strokeRect(24, 24, tw - 48, th - 48);
      tctx.globalAlpha = 1;
    }

    this.texture.needsUpdate = true;
  }

  public renderTo2D(
    ctx: CanvasRenderingContext2D,
    subjectCanvas: HTMLCanvasElement,
    cfg: StudioConfig,
    phase: number,
    zoom: number
  ): boolean {
    if (!this.runtime) return false;
    const { renderer } = this.runtime;

    if (
      renderer.domElement.width !== this.stageW ||
      renderer.domElement.height !== this.stageH
    ) {
      renderer.setSize(this.stageW, this.stageH, false);
    }

    this.camera.aspect = this.stageW / Math.max(1, this.stageH);
    this.camera.updateProjectionMatrix();

    this.updateIdentityTexture(subjectCanvas, cfg);

    const tf = compute3DTransform(
      {
        mode: this.mode,
        spinCycles: cfg.spin_3d ?? 1,
        tiltDeg: cfg.tilt_3d ?? 18,
        drift: cfg.drift,
      },
      phase
    );

    const userScale = ((cfg.scale_3d ?? 100) / 100) * zoom;
    const offsetXWorld = ((cfg.x - 50) / 50) * 2.1;
    const offsetYWorld = -((cfg.y - 50) / 50) * 1.25;

    this.rootGroup.position.set(offsetXWorld, offsetYWorld + tf.posY, 0);
    this.rootGroup.rotation.set(tf.rotX, tf.rotY, tf.rotZ);
    this.rootGroup.scale.setScalar(userScale);
    this.accentGroup.rotation.y = tf.ringSpin * 0.5;

    if (this.mode === 'ribbon' || this.mode === 'torus') {
      this.texture.offset.set(tf.uvOffsetX, tf.uvOffsetY);
    } else {
      this.texture.offset.set(0, 0);
    }

    renderer.render(this.scene, this.camera);
    ctx.drawImage(renderer.domElement, 0, 0, this.stageW, this.stageH);
    return true;
  }

  public dispose(): void {
    this.texture.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries = [];
    this.materials = [];
  }
}
