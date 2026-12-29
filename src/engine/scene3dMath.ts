/**
 * Pure 3D Motion Engine definitions and deterministic periodic kinematics (OBJ-05).
 * Kept DOM/WebGL-free so it can be thoroughly unit tested in Node.
 */

export type Mode3D =
  | 'none'
  | 'sphere'
  | 'cube'
  | 'cylinder'
  | 'torus'
  | 'ribbon'
  | 'disc'
  | 'monolith';

export type Material3D = 'chrome' | 'neon' | 'matte' | 'glass';

export interface Mode3DDefinition {
  id: Mode3D;
  label: string;
  description: string;
}

export const MODES_3D: Mode3DDefinition[] = [
  { id: 'none', label: '2D Clásico', description: 'Escenario 2D directo sin proyección 3D.' },
  { id: 'sphere', label: 'Esfera Orbital', description: 'Globo 3D envuelto con anillo ecuatorial metálico.' },
  { id: 'cube', label: 'Cubo Escénico', description: 'Cubo arquitectónico con marco de titanio en sus aristas.' },
  { id: 'cylinder', label: 'Cilindro LED', description: 'Columna cilíndrica rotativa con tapas metálicas.' },
  { id: 'torus', label: 'Toroide Infinito', description: 'Anillo 3D escultural con órbitas cromadas.' },
  { id: 'ribbon', label: 'Cinta 3D', description: 'Banda envolvente flotante con rieles metálicos.' },
  { id: 'disc', label: 'Vinilo / Moneda 3D', description: 'Medallón biselado de doble cara con aro metálico.' },
  { id: 'monolith', label: 'Monolito 3D', description: 'Pantalla escultórica biselada en rotación espacial.' },
];

export const MATERIALS_3D: { id: Material3D; label: string }[] = [
  { id: 'chrome', label: 'Cromo' },
  { id: 'neon', label: 'LED Neón' },
  { id: 'matte', label: 'Mate' },
  { id: 'glass', label: 'Cristal' },
];

export const VALID_MODES_3D = new Set<string>(MODES_3D.map((m) => m.id));
export const VALID_MATERIALS_3D = new Set<string>(MATERIALS_3D.map((m) => m.id));

export interface Transform3DState {
  rotX: number;
  rotY: number;
  rotZ: number;
  posY: number;
  uvOffsetX: number;
  uvOffsetY: number;
  ringSpin: number;
}

const TAU = Math.PI * 2;

/**
 * Compute strictly periodic 3D transform angles & UV scroll offsets for phase in [0, 1].
 * Guarantees compute3DTransform(params, 0) === compute3DTransform(params, 1) modulo 2π / 1.
 */
export function compute3DTransform(
  params: {
    mode: Exclude<Mode3D, 'none'>;
    spinCycles: number; // integer 1..4
    tiltDeg: number; // -45..45
    drift: number; // 0..50
  },
  rawPhase: number
): Transform3DState {
  let p = ((rawPhase % 1) + 1) % 1;
  if (Math.abs(p) < 1e-12 || Math.abs(p - 1) < 1e-12) {
    p = 0;
  }

  const k = Math.max(1, Math.round(params.spinCycles));
  const q = TAU * p * k;
  const baseTilt = (params.tiltDeg * Math.PI) / 180;
  const bobAmp = (params.drift / 50) * 0.14;
  const posY = Math.sin(TAU * p) * bobAmp;

  switch (params.mode) {
    case 'sphere':
      return {
        rotX: baseTilt + Math.sin(TAU * p) * 0.12,
        rotY: q,
        rotZ: Math.cos(TAU * p) * 0.08,
        posY,
        uvOffsetX: (p * k) % 1,
        uvOffsetY: 0,
        ringSpin: -q * 1,
      };

    case 'cube':
      return {
        rotX: baseTilt + Math.sin(q) * 0.34,
        rotY: q,
        rotZ: Math.sin(TAU * p) * 0.18,
        posY,
        uvOffsetX: 0,
        uvOffsetY: 0,
        ringSpin: q,
      };

    case 'cylinder':
      return {
        rotX: baseTilt,
        rotY: q,
        rotZ: Math.sin(TAU * p) * 0.09,
        posY,
        uvOffsetX: (p * k) % 1,
        uvOffsetY: 0,
        ringSpin: -q,
      };

    case 'torus':
      return {
        rotX: baseTilt + Math.sin(q) * 0.42,
        rotY: q,
        rotZ: Math.cos(TAU * p) * 0.25,
        posY,
        uvOffsetX: (p * k) % 1,
        uvOffsetY: (p * k) % 1,
        ringSpin: -q,
      };

    case 'ribbon':
      return {
        rotX: baseTilt + Math.sin(TAU * p) * 0.14,
        rotY: q,
        rotZ: 0.16 * Math.cos(TAU * p),
        posY,
        uvOffsetX: (p * k) % 1,
        uvOffsetY: 0,
        ringSpin: q,
      };

    case 'disc':
      return {
        rotX: baseTilt * 0.65 + Math.sin(TAU * p) * 0.14,
        rotY: q,
        rotZ: Math.sin(TAU * p) * 0.1,
        posY,
        uvOffsetX: 0,
        uvOffsetY: 0,
        ringSpin: q,
      };

    case 'monolith':
      return {
        rotX: baseTilt * 0.5 + Math.sin(TAU * p) * 0.1,
        rotY: q,
        rotZ: Math.cos(TAU * p) * 0.06,
        posY,
        uvOffsetX: 0,
        uvOffsetY: 0,
        ringSpin: -q,
      };
  }
}
