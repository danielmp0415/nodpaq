import { useRef, useState, type ChangeEvent } from "react";
import { reducirFoto } from "../../lib/reducirFoto";
import estilos from "./Formulario.module.css";

// La foto se reduce al elegirla; si falla, la confirmación sigue pudiendo hacerse sin foto.
export function useFoto() {
  const [foto, setFoto] = useState<string | null>(null);
  const [errorFoto, setErrorFoto] = useState("");
  const [reduciendo, setReduciendo] = useState(false);
  const ultima = useRef(0); // solo cuenta la última foto elegida
  const elegir = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    const n = ++ultima.current;
    const vigente = () => n === ultima.current;
    setErrorFoto("");
    setReduciendo(true);
    reducirFoto(archivo)
      .then((url) => vigente() && setFoto(url), () => vigente() && (setFoto(null), setErrorFoto("No se pudo procesar la foto, intenta con otra")))
      .finally(() => vigente() && setReduciendo(false));
  };
  return { foto, errorFoto, reduciendo, elegir };
}
export type Foto = ReturnType<typeof useFoto>;

export function CampoFoto({ f, etiqueta }: { f: Foto; etiqueta: string }) {
  return (
    <div className={estilos.grupo}>
      <label htmlFor="foto">{etiqueta}</label>
      <input id="foto" type="file" accept="image/jpeg,image/png" capture="environment" onChange={f.elegir} />
      {f.errorFoto && <p role="alert" className={estilos.error}>{f.errorFoto}</p>}
      {f.foto && <img className={estilos.vista} src={f.foto} alt="Vista previa de la foto" />}
    </div>
  );
}
