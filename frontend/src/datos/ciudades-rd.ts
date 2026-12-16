// Centros aproximados de las ciudades principales, para el cotizador del landing (sin cuenta no hay direcciones).
export const CIUDADES_RD = [
  { nombre: "Santo Domingo", lat: 18.4861, lng: -69.9312 },
  { nombre: "Santiago", lat: 19.4517, lng: -70.697 },
  { nombre: "La Vega", lat: 19.2221, lng: -70.5296 },
  { nombre: "Puerto Plata", lat: 19.7808, lng: -70.6871 },
  { nombre: "San Francisco de Macorís", lat: 19.3008, lng: -70.2526 },
  { nombre: "Moca", lat: 19.3942, lng: -70.5253 },
  { nombre: "Bonao", lat: 18.9369, lng: -70.4094 },
  { nombre: "Mao", lat: 19.5517, lng: -71.0781 },
  { nombre: "Montecristi", lat: 19.8484, lng: -71.6455 },
  { nombre: "Nagua", lat: 19.3832, lng: -69.8474 },
  { nombre: "Samaná", lat: 19.2056, lng: -69.3369 },
  { nombre: "San Pedro de Macorís", lat: 18.4539, lng: -69.3086 },
  { nombre: "La Romana", lat: 18.4273, lng: -68.9728 },
  { nombre: "Higüey", lat: 18.615, lng: -68.7076 },
  { nombre: "San Cristóbal", lat: 18.4167, lng: -70.1067 },
  { nombre: "Baní", lat: 18.2796, lng: -70.3319 },
  { nombre: "Azua", lat: 18.4532, lng: -70.7348 },
  { nombre: "Barahona", lat: 18.2085, lng: -71.1008 },
] as const;

export type Ciudad = (typeof CIUDADES_RD)[number]["nombre"];
export const ciudad = (nombre: string) => CIUDADES_RD.find((c) => c.nombre === nombre) ?? CIUDADES_RD[0];
