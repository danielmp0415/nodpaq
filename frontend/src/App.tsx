import { createBrowserRouter, RouterProvider } from "react-router";
import { ToastProvider } from "./componentes/Toast";
import { rutas } from "./rutas";
import { SesionProvider } from "./sesion/sesion";

const router = createBrowserRouter(rutas);

export default function App() {
  return (
    <SesionProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </SesionProvider>
  );
}
