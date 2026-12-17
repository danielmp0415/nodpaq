// Conjuntos de CP-11: 120 pedidos del eje de Santo Domingo. Los de 30 y 60 son los primeros de la misma lista (anidados).
// Todo sale de una semilla fija: la misma lista en cada corrida y en cada equipo.
export const CONJUNTOS = [30, 60, 120];
const DIAS = 4; // cada conjunto se reparte en 4 días: a más pedidos, más densidad por día (no más días)
const SEMILLA = 11;

type Zona = [nombre: string, provincia: string, lat: number, lng: number];
const ORIGENES: Zona[] = [
  ["Zona Industrial de Herrera", "Santo Domingo", 18.479, -69.964],
  ["Zona Industrial de Haina", "San Cristóbal", 18.421, -70.028],
  ["Parque Industrial Duarte km 22", "Santo Domingo", 18.554, -70.072],
  ["Av. John F. Kennedy", "Distrito Nacional", 18.488, -69.931],
  ["Av. San Vicente de Paúl", "Santo Domingo", 18.495, -69.857],
  ["Zona Franca San Isidro", "Santo Domingo", 18.496, -69.765],
  ["Puerto Caucedo", "Santo Domingo", 18.432, -69.633],
  ["Mercado Nuevo, Av. Duarte", "Distrito Nacional", 18.502, -69.902],
];
const DESTINOS: Zona[] = [
  ["Villa Mella", "Santo Domingo", 18.553, -69.905],
  ["Los Alcarrizos", "Santo Domingo", 18.517, -70.016],
  ["Boca Chica", "Santo Domingo", 18.453, -69.606],
  ["Ensanche Naco", "Distrito Nacional", 18.477, -69.927],
  ["Zona Colonial", "Distrito Nacional", 18.473, -69.884],
  ["Los Mina", "Santo Domingo", 18.504, -69.852],
  ["Sabana Perdida", "Santo Domingo", 18.54, -69.861],
  ["Pantoja", "Santo Domingo", 18.52, -69.982],
  ["San Cristóbal centro", "San Cristóbal", 18.417, -70.109],
  ["Bella Vista", "Distrito Nacional", 18.453, -69.942],
  ["Ciudad Juan Bosch", "Santo Domingo", 18.498, -69.79],
  ["Gazcue", "Distrito Nacional", 18.466, -69.899],
];

/** Generador pseudoaleatorio mulberry32: Math.random no admite semilla. */
function aleatorio(semilla: number): () => number {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const azar = aleatorio(SEMILLA);
const entre = (min: number, max: number, decimales: number) => Number((min + azar() * (max - min)).toFixed(decimales));

/** Un punto a unos 800 m o menos del centro de una zona (dos pedidos no comparten la puerta exacta). */
function punto(zonas: Zona[]) {
  const [direccion, provincia, lat, lng] = zonas[Math.floor(azar() * zonas.length)];
  return { direccion, provincia, lat: entre(lat - 0.005, lat + 0.005, 6), lng: entre(lng - 0.005, lng + 0.005, 6) };
}

/** Carga parcial de una MiPyme: 100 a 1,200 kg, con densidad de 150 a 350 kg/m³. */
export const PEDIDOS = Array.from({ length: Math.max(...CONJUNTOS) }, (_, i) => {
  const pesoKg = entre(100, 1200, 0);
  return {
    empresa: (i % 5) + 1, // las 5 empresas de la semilla, por turnos
    dia: Math.floor(azar() * DIAS),
    origen: punto(ORIGENES), destino: punto(DESTINOS),
    pesoKg, volumenM3: Number((pesoKg / entre(150, 350, 0)).toFixed(2)), bultos: entre(1, 20, 0),
    destinatario: { nombre: "Recepción", telefono: "8095550101" },
  };
});
