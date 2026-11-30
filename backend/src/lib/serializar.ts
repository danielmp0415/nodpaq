// Cola en memoria: una consolidación a la vez, para que dos pedidos simultáneos no llenen la misma ruta de más.
// shortcut: solo vale con una instancia del backend; con varias usar pg_advisory_lock
export function crearCola() {
  let cola: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const resultado = cola.then(fn);
    cola = resultado.catch(() => undefined); // un fallo no bloquea a los siguientes
    return resultado;
  };
}

/** La cola de las consolidaciones (y lo que toca rutas o cobros). */
export const serializar = crearCola();
