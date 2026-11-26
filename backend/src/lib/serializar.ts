// Cola en memoria: una consolidación a la vez, para que dos pedidos simultáneos no llenen la misma ruta de más.
// shortcut: solo vale con una instancia del backend; con varias usar pg_advisory_lock
let cola: Promise<unknown> = Promise.resolve();

export function serializar<T>(fn: () => Promise<T>): Promise<T> {
  const resultado = cola.then(fn);
  cola = resultado.catch(() => undefined); // un fallo no bloquea a los siguientes
  return resultado;
}
