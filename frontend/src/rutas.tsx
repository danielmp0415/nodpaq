import type { RouteObject } from "react-router";
import { Layout } from "./componentes/Layout";
import { RutaProtegida } from "./componentes/RutaProtegida";
import { DetallePedido } from "./paginas/empresa/DetallePedido";
import { Etiquetas } from "./paginas/empresa/Etiquetas";
import { EvaluacionRutas } from "./paginas/empresa/EvaluacionRutas";
import { NuevoPedido } from "./paginas/empresa/NuevoPedido";
import { PanelEmpresa } from "./paginas/empresa/PanelEmpresa";
import { PedidoAsignado } from "./paginas/empresa/PedidoAsignado";
import { Pedidos } from "./paginas/empresa/Pedidos";
import { PlanDeRuta } from "./paginas/empresa/PlanDeRuta";
import { Recibo } from "./paginas/empresa/Recibo";
import { ResumenPedido } from "./paginas/empresa/ResumenPedido";
import { Sucursales } from "./paginas/empresa/Sucursales";
import { Usuarios } from "./paginas/empresa/Usuarios";
import { ConfirmarEntrega } from "./paginas/conductor/ConfirmarEntrega";
import { MisRutas } from "./paginas/conductor/MisRutas";
import { ReportarIncidencia } from "./paginas/conductor/ReportarIncidencia";
import { RutaDeHoy } from "./paginas/conductor/RutaDeHoy";
import { ErrorGeneral, NoEncontrada } from "./paginas/Errores";
import { Perfil } from "./paginas/Perfil";
import { Conductores } from "./paginas/transportista/Conductores";
import { DetalleRuta } from "./paginas/transportista/DetalleRuta";
import { Flota } from "./paginas/transportista/Flota";
import { Ganancias } from "./paginas/transportista/Ganancias";
import { PanelTransportista } from "./paginas/transportista/PanelTransportista";
import { RutasAsignadas } from "./paginas/transportista/RutasAsignadas";
import { CodigoVerificacion } from "./paginas/publico/CodigoVerificacion";
import { Landing } from "./paginas/publico/Landing";
import { Login } from "./paginas/publico/Login";
import { Recuperar } from "./paginas/publico/Recuperar";
import { Registro } from "./paginas/publico/Registro";
import { Restablecer } from "./paginas/publico/Restablecer";
import { Privacidad } from "./paginas/publico/Privacidad";
import { Terminos } from "./paginas/publico/Terminos";
import { Aprobaciones } from "./paginas/plataforma/Aprobaciones";
import { Cobros } from "./paginas/plataforma/Cobros";
import { Errores } from "./paginas/plataforma/Errores";
import { DetalleEmpresa } from "./paginas/plataforma/DetalleEmpresa";
import { Empresas } from "./paginas/plataforma/Empresas";
import { AprobarTransportista } from "./paginas/plataforma/AprobarTransportista";
import { Incidencias } from "./paginas/plataforma/Incidencias";
import { Liquidaciones } from "./paginas/plataforma/Liquidaciones";
import { PanelPlataforma } from "./paginas/plataforma/PanelPlataforma";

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
      { path: "/", element: <Landing /> }, // sin sesión → landing; con sesión → su panel
      {
        element: <RutaProtegida roles={["CLIENTE", "ADMIN_CLIENTE"]} />,
        children: [{
          element: <Layout />,
          children: [
            { path: "/empresa", element: <PanelEmpresa /> },
            { path: "/empresa/pedidos", element: <Pedidos /> },
            { path: "/empresa/perfil", element: <Perfil /> },
            { path: "/empresa/pedidos/nuevo", element: <NuevoPedido /> },
            { path: "/empresa/pedidos/:id/evaluacion", element: <EvaluacionRutas /> },
            { path: "/empresa/pedidos/:id/asignado", element: <PedidoAsignado /> },
            {
              path: "/empresa/pedidos/:id",
              element: <DetallePedido />,
              children: [
                { index: true, element: <ResumenPedido /> },
                { path: "ruta", element: <PlanDeRuta /> },
                { path: "recibo", element: <Recibo /> },
                { path: "etiquetas", element: <Etiquetas /> },
              ],
            },
            {
              element: <RutaProtegida roles={["ADMIN_CLIENTE"]} />,
              children: [{ path: "/empresa/sucursales", element: <Sucursales /> }, { path: "/empresa/usuarios", element: <Usuarios /> }],
            },
          ],
        }],
      },
      {
        element: <RutaProtegida roles={["ADMIN_TRANSPORTISTA"]} />,
        children: [{
          element: <Layout />,
          children: [
            { path: "/transportista", element: <PanelTransportista /> },
            { path: "/transportista/rutas", element: <RutasAsignadas /> },
            { path: "/transportista/rutas/:id", element: <DetalleRuta /> },
            { path: "/transportista/flota", element: <Flota /> },
            { path: "/transportista/conductores", element: <Conductores /> },
            { path: "/transportista/ganancias", element: <Ganancias /> },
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
          { path: "/conductor/rutas/:rutaId/paradas/:pedidoId/entrega", element: <ConfirmarEntrega /> },
          { path: "/conductor/rutas/:rutaId/incidencia", element: <ReportarIncidencia /> },
          { path: "/conductor/perfil", element: <Perfil /> },
        ] }],
      },
      {
        element: <RutaProtegida roles={["ADMIN_PLATAFORMA"]} />,
        children: [{ element: <Layout />, children: [
          { path: "/plataforma", element: <PanelPlataforma /> },
          { path: "/plataforma/aprobaciones", element: <Aprobaciones /> },
          { path: "/plataforma/aprobaciones/:id", element: <AprobarTransportista /> },
          { path: "/plataforma/empresas", element: <Empresas /> },
          { path: "/plataforma/empresas/:id", element: <DetalleEmpresa /> },
          { path: "/plataforma/pedidos", element: <Pedidos /> },
          {
            path: "/plataforma/pedidos/:id",
            element: <DetallePedido />,
            children: [
              { index: true, element: <ResumenPedido /> },
              { path: "ruta", element: <PlanDeRuta /> },
              { path: "recibo", element: <Recibo /> },
            ],
          },
          { path: "/plataforma/rutas", element: <RutasAsignadas /> },
          { path: "/plataforma/rutas/:id", element: <DetalleRuta /> },
          { path: "/plataforma/incidencias", element: <Incidencias /> },
          { path: "/plataforma/liquidaciones", element: <Liquidaciones /> },
          { path: "/plataforma/cobros", element: <Cobros /> },
          { path: "/plataforma/errores", element: <Errores /> },
          { path: "/plataforma/perfil", element: <Perfil /> },
        ] }],
      },
      { path: "*", element: <NoEncontrada /> },
    ],
  },
];
