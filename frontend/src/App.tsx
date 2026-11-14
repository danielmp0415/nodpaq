import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

type Health = { status: string; database: string };

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/health`)
      .then((res) => res.json() as Promise<Health>)
      .then(setHealth)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  return (
    <main style={{ fontFamily: "sans-serif", padding: 32 }}>
      <h1>Carga Compartida B2B</h1>
      {error && <p>Backend no disponible: {error}</p>}
      {!error && !health && <p>Conectando con el backend…</p>}
      {health && (
        <p>
          Backend: {health.status} · Base de datos: {health.database}
        </p>
      )}
    </main>
  );
}
