const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un id de la URL que no sea uuid haría fallar la consulta (22P02): se trata como «no existe». */
export const isUuid = (v: string) => UUID.test(v);
