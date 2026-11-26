import { BrowserRouter, Route, Routes } from "react-router";
import { SesionProvider } from "./sesion/sesion";

export default function App() {
  return (
    <SesionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<p>Plataforma Digital de Optimización Logística</p>} />
        </Routes>
      </BrowserRouter>
    </SesionProvider>
  );
}
