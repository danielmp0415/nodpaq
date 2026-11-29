import estilos from "./Paginacion.module.css";

type Props = { pagina: number; total: number; porPagina: number; ir: (pagina: number) => void };

/** "Mostrando 11–20 de 34" con Anterior/Siguiente; no se muestra si todo cabe en una página. */
export function Paginacion({ pagina, total, porPagina, ir }: Props) {
  const paginas = Math.ceil(total / porPagina);
  if (paginas <= 1) return null;
  const desde = (pagina - 1) * porPagina + 1;
  return (
    <nav className={estilos.paginacion} aria-label="Paginación">
      <span>{`Mostrando ${desde}–${Math.min(pagina * porPagina, total)} de ${total}`}</span>
      <div>
        <button type="button" onClick={() => ir(pagina - 1)} disabled={pagina === 1}>Anterior</button>
        <span>{`Página ${pagina} de ${paginas}`}</span>
        <button type="button" onClick={() => ir(pagina + 1)} disabled={pagina === paginas}>Siguiente</button>
      </div>
    </nav>
  );
}
