// Sustituto de @faker-js/faker (override en e2e/package.json). Newman fija la versión 5.5.3, que tiene una vulnerabilidad
// alta (GHSA-qxc2-j82w-r537), y no arranca con la corregida. Postman solo lo usa para las variables {{$random...}}, que
// nuestra colección no usa. Quitarlo cuando postman-collection traiga un faker corregido.
const sinFaker = () => {
  throw new Error("Las variables {{$random...}} de Postman no están disponibles: ver e2e/postman/sin-faker");
};
const modulo = new Proxy({}, { get: () => sinFaker });
module.exports = new Proxy({}, { get: () => modulo });
