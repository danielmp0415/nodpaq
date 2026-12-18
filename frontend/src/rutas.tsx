import type { ComponentType } from "react";
import type { RouteObject } from "react-router";
import { Layout } from "./componentes/Layout";
import { RutaProtegida } from "./componentes/RutaProtegida";
import { ConfirmarDevolucion } from "./paginas/conductor/ConfirmarDevolucion";
import { ConfirmarRecogida } from "./paginas/conductor/ConfirmarRecogida";
import { ConfirmarEntrega } from "./paginas/conductor/ConfirmarEntrega";
import { NoEntregado } from "./paginas/conductor/NoEntregado";
import { MisRutas } from "./paginas/conductor/MisRutas";
import { ReportarIncidencia } from "./paginas/conductor/ReportarIncidencia";
import { RutaDeHoy } from "./paginas/conductor/RutaDeHoy";
import { ErrorGeneral, NoEncontrada } from "./paginas/Errores";
import { Perfil } from "./paginas/Perfil";
import { DetalleRuta } from "./paginas/transportista/DetalleRuta";
import { CodigoVerificacion } from "./paginas/publico/CodigoVerificacion";
import { Landing } from "./paginas/publico/Landing";
import { Login } from "./paginas/publico/Login";
import { Recuperar } from "./paginas/publico/Recuperar";
import { Registro } from "./paginas/publico/Registro";
import { Restablecer } from "./paginas/publico/Restablecer";
import { Seguimiento } from "./paginas/publico/Seguimiento";
import { Privacidad } from "./paginas/publico/Privacidad";
import { Terminos } from "./paginas/publico/Terminos";

// Las páginas de empresa, transportista y plataforma se bajan al entrar a ellas: el landing y el login no cargan toda la app.
// Las del conductor (y las que comparte) van en el bundle principal: el service worker solo guarda ese, y su app abre sin señal.
function pagina<K extends string, M extends Record<K, ComponentType>>(cargar: () => Promise<M>, nombre: K) {
  return { lazy: async () => ({ Component: (await cargar())[nombre] }) };
}

export const rutas: RouteObject[] = [
  {
    errorElement: <ErrorGeneral />,
    children: [
      { path: "/login", element: <Login /> },
      { path: "/login/codigo", element: <CodigoVerificacion /> },
      { path: "/registro", element: <Registro /> },
      { path: "/recuperar", element: <Recuperar /> },
      { path: "/restablecer", element: <Restablecer /> },
      { path: "/terminos", element: <Terminos /> },
      { path: "/privacidad", element: <Privacidad /> },
      { path: "/seguimiento/:token", element: <Seguimiento /> },
      { path: "/", element: <Landing /> }, // sin sesión → landing; con sesión → su panel
      {
        element: <RutaProtegida roles={["CLIENTE", "ADMIN_CLIENTE"]} />,
        children: [{
          element: <Layout />,
          children: [
            { path: "/empresa", ...pagina(() => import("./paginas/empresa/PanelEmpresa"), "PanelEmpresa") },
            { path: "/empresa/pedidos", ...pagina(() => import("./paginas/empresa/Pedidos"), "Pedidos") },
            { path: "/empresa/perfil", element: <Perfil /> },
            { path: "/empresa/facturacion", ...pagina(() => import("./paginas/empresa/Facturacion"), "Facturacion") },
            { path: "/empresa/pedidos/nuevo", ...pagina(() => import("./paginas/empresa/NuevoPedido"), "NuevoPedido") },
            { path: "/empresa/pedidos/:id/evaluacion", ...pagina(() => import("./paginas/empresa/EvaluacionRutas"), "EvaluacionRutas") },
            { path: "/empresa/pedidos/:id/editar", ...pagina(() => import("./paginas/empresa/EditarPedido"), "EditarPedido") },
            { path: "/empresa/pedidos/:id/asignado", ...pagina(() => import("./paginas/empresa/PedidoAsignado"), "PedidoAsignado") },
            {
              path: "/empresa/pedidos/:id",
              ...pagina(() => import("./paginas/empresa/DetallePedido"), "DetallePedido"),
              children: [
                { index: true, ...pagina(() => import("./paginas/empresa/ResumenPedido"), "ResumenPedido") },
                { path: "ruta", ...pagina(() => import("./paginas/empresa/PlanDeRuta"), "PlanDeRuta") },
                { path: "recibo", ...pagina(() => import("./paginas/empresa/Recibo"), "Recibo") },
                { path: "etiquetas", ...pagina(() => import("./paginas/empresa/Etiquetas"), "Etiquetas") },
              ],
            },
            {
              element: <RutaProtegida roles={["ADMIN_CLIENTE"]} />,
              children: [{ path: "/empresa/sucursales", ...pagina(() => import("./paginas/empresa/Sucursales"), "Sucursales") }, { path: "/empresa/usuarios", ...pagina(() => import("./paginas/empresa/Usuarios"), "Usuarios") }],
            },
          ],
        }],
      },
      {
        element: <RutaProtegida roles={["ADMIN_TRANSPORTISTA"]} />,
        children: [{
          element: <Layout />,
          children: [
            { path: "/transportista", ...pagina(() => import("./paginas/transportista/PanelTransportista"), "PanelTransportista") },
            { path: "/transportista/rutas", ...pagina(() => import("./paginas/transportista/RutasAsignadas"), "RutasAsignadas") },
            { path: "/transportista/rutas/:id", element: <DetalleRuta /> },
            { path: "/transportista/flota", ...pagina(() => import("./paginas/transportista/Flota"), "Flota") },
            { path: "/transportista/conductores", ...pagina(() => import("./paginas/transportista/Conductores"), "Conductores") },
            { path: "/transportista/ganancias", ...pagina(() => import("./paginas/transportista/Ganancias"), "Ganancias") },
            { path: "/transportista/reclamos", ...pagina(() => import("./paginas/transportista/ReclamosTransportista"), "ReclamosTransportista") },
            { path: "/transportista/perfil", element: <Perfil /> },
          ],
        }],
      },
      {
        element: <RutaProtegida roles={["CONDUCTOR"]} />,
        children: [{ element: <Layout />, children: [
          { path: "/conductor", element: <RutaDeHoy /> },
          { path: "/conductor/rutas", element: <MisRutas /> },
          { path: "/conductor/rutas/:id", element: <DetalleRuta /> },
          { path: "/conductor/rutas/:rutaId/paradas/:pedidoId/recogida", element: <ConfirmarRecogida /> },
          { path: "/conductor/rutas/:rutaId/paradas/:pedidoId/entrega", element: <ConfirmarEntrega /> },
          { path: "/conductor/rutas/:rutaId/paradas/:pedidoId/no-entrega", element: <NoEntregado /> },
          { path: "/conductor/rutas/:rutaId/paradas/:pedidoId/devolucion", element: <ConfirmarDevolucion /> },
          { path: "/conductor/rutas/:rutaId/incidencia", element: <ReportarIncidencia /> },
          { path: "/conductor/perfil", element: <Perfil /> },
        ] }],
      },
      {
        element: <RutaProtegida roles={["ADMIN_PLATAFORMA"]} />,
        children: [{ element: <Layout />, children: [
          { path: "/plataforma", ...pagina(() => import("./paginas/plataforma/PanelPlataforma"), "PanelPlataforma") },
          { path: "/plataforma/aprobaciones", ...pagina(() => import("./paginas/plataforma/Aprobaciones"), "Aprobaciones") },
          { path: "/plataforma/aprobaciones/:id", ...pagina(() => import("./paginas/plataforma/AprobarTransportista"), "AprobarTransportista") },
          { path: "/plataforma/empresas", ...pagina(() => import("./paginas/plataforma/Empresas"), "Empresas") },
          { path: "/plataforma/empresas/:id", ...pagina(() => import("./paginas/plataforma/DetalleEmpresa"), "DetalleEmpresa") },
          { path: "/plataforma/pedidos", ...pagina(() => import("./paginas/empresa/Pedidos"), "Pedidos") },
          {
            path: "/plataforma/pedidos/:id",
            ...pagina(() => import("./paginas/empresa/DetallePedido"), "DetallePedido"),
            children: [
              { index: true, ...pagina(() => import("./paginas/empresa/ResumenPedido"), "ResumenPedido") },
              { path: "ruta", ...pagina(() => import("./paginas/empresa/PlanDeRuta"), "PlanDeRuta") },
              { path: "recibo", ...pagina(() => import("./paginas/empresa/Recibo"), "Recibo") },
            ],
          },
          { path: "/plataforma/rutas", ...pagina(() => import("./paginas/transportista/RutasAsignadas"), "RutasAsignadas") },
          { path: "/plataforma/rutas/:id", element: <DetalleRuta /> },
          { path: "/plataforma/incidencias", ...pagina(() => import("./paginas/plataforma/Incidencias"), "Incidencias") },
          { path: "/plataforma/reclamos", ...pagina(() => import("./paginas/plataforma/Reclamos"), "Reclamos") },
          { path: "/plataforma/liquidaciones", ...pagina(() => import("./paginas/plataforma/Liquidaciones"), "Liquidaciones") },
          { path: "/plataforma/cobros", ...pagina(() => import("./paginas/plataforma/Cobros"), "Cobros") },
          { path: "/plataforma/errores", ...pagina(() => import("./paginas/plataforma/Errores"), "Errores") },
          { path: "/plataforma/perfil", element: <Perfil /> },
        ] }],
      },
      { path: "*", element: <NoEncontrada /> },
    ],
  },
];
