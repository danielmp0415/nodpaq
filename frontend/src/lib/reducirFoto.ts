/** Foto del recibido: el lado mayor queda en `maxLado` px como máximo y sale como data URL JPEG (calidad 0.8). */
export async function reducirFoto(archivo: File, maxLado = 1600): Promise<string> {
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, maxLado / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext("2d")?.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  return lienzo.toDataURL("image/jpeg", 0.8);
}
