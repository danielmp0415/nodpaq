import { useEffect } from "react";
import { isRouteErrorResponse, Link, useNavigate, useRouteError } from "react-router";
import { Boton } from "../componentes/Boton";
import { useBases } from "../lib/bases";
import { reportarError } from "../lib/reportarError";
import estilos from "./Errores.module.css";

type Props = { codigo?: string; etiqueta: string; titulo: string; texto: string; children?: React.ReactNode };

function Pantalla({ codigo, etiqueta, titulo, texto, children }: Props) {
  return (
    <div className={estilos.pantalla}>
      {codigo && <p className={estilos.codigo}>{codigo}</p>}
      <p className={estilos.etiqueta}>{etiqueta}</p>
      <h1>{titulo}</h1>
      <p>{texto}</p>
      <div className={estilos.acciones}>{children}</div>
    </div>
  );
}

function Acciones() {
  const volver = useNavigate();
  return (
    <>
      <Link to="/" className={estilos.inicio}>Ir al inicio</Link>
      <Boton variante="secundario" onClick={() => void volver(-1)}>Volver atrás</Boton>
    </>
  );
}

export const NoEncontrada = () => (
  <Pantalla codigo="404" etiqueta="PÁGINA NO ENCONTRADA" titulo="Esta ruta no lleva a ninguna parte"
    texto="La dirección puede estar mal escrita o la página ya no existe. Revisa el enlace o vuelve al inicio.">
    <Acciones />
  </Pantalla>
);

export const SinAcceso = () => (
  <Pantalla codigo="403" etiqueta="SIN ACCESO" titulo="No tienes acceso a esta página"
    texto="Tu rol no incluye esta sección. Vuelve al inicio para seguir trabajando.">
    <Acciones />
  </Pantalla>
);

// errorElement de la raíz (rutas.tsx): una página que se rompe al dibujarse cae aquí, y el error se reporta al backend.
export function ErrorGeneral() {
  const error = useRouteError();
  useEffect(() => {
    if (error !== undefined && !isRouteErrorResponse(error)) reportarError("render", error); // un 404 del router no es un fallo
  }, [error]);
  return (
    <Pantalla etiqueta="ALGO SALIÓ MAL" titulo="Ocurrió un error inesperado"
      texto="No pudimos mostrar esta página. Vuelve al inicio e inténtalo de nuevo.">
      <Acciones />
    </Pantalla>
  );
}

export const ErrorAlCargar = ({ mensaje, reintentar }: { mensaje: string; reintentar: () => void }) => (
  <Pantalla etiqueta="NO SE PUDO CARGAR" titulo="No pudimos cargar la información" texto={mensaje}>
    <Boton onClick={reintentar}>Reintentar</Boton>
  </Pantalla>
);

// 404 de un pedido ajeno: el backend no distingue "no existe" de "no es tuyo".
export function PedidoNoEncontrado() {
  const { plataforma, pedidos } = useBases();
  return (
    <Pantalla codigo="404" etiqueta="PEDIDO NO ENCONTRADO" titulo="Pedido no encontrado"
      texto={plataforma ? "El pedido no existe." : "El pedido no existe o no pertenece a tu empresa o sucursal."}>
      <Link to={pedidos} className={estilos.inicio}>Ir a Pedidos</Link>
    </Pantalla>
  );
}
