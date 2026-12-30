/**
 * Una Apple de mentira para los tests: cadena X.509 ES256 real (raíz, intermedia y hoja) con las extensiones que exige
 * la librería de Apple, y JWS firmados con la clave de la hoja. Lo único que cambia es la raíz de confianza.
 */
import { createSign } from "node:crypto";
import { createRequire } from "node:module";

type Clave = { pem: string; objeto: unknown };
const requireApple = createRequire(createRequire(import.meta.url).resolve("@apple/app-store-server-library"));
const { KEYUTIL, KJUR } = requireApple("jsrsasign");

function clave(): Clave {
  const { prvKeyObj } = KEYUTIL.generateKeypair("EC", "secp256r1");
  prvKeyObj.isPublic = false;
  return { pem: KEYUTIL.getPEM(prvKeyObj, "PKCS8PRV"), objeto: prvKeyObj };
}

function certificado(datos: { sujeto: string; emisor: string; publica: Clave; firma: Clave; ca: boolean; oid?: string }): Buffer {
  const ext: Record<string, unknown>[] = [{ extname: "basicConstraints", critical: true, cA: datos.ca }];
  if (datos.oid) ext.push({ extname: datos.oid, extn: "0500" });
  const cert = new KJUR.asn1.x509.Certificate({
    version: 3,
    serial: { int: Math.floor(Math.random() * 1e9) + 1 },
    issuer: { str: `/CN=${datos.emisor}` },
    subject: { str: `/CN=${datos.sujeto}` },
    notbefore: "20200101000000Z",
    notafter: "20400101000000Z",
    sbjpubkey: datos.publica.objeto,
    ext,
    sigalg: "SHA256withECDSA",
    cakey: datos.firma.objeto,
  });
  return Buffer.from(cert.getEncodedHex(), "hex");
}

const b64 = (dato: unknown) => Buffer.from(JSON.stringify(dato)).toString("base64url");

export function appleDePrueba() {
  const [raiz, intermedia, hoja] = [clave(), clave(), clave()];
  const certRaiz = certificado({ sujeto: "Raiz", emisor: "Raiz", publica: raiz, firma: raiz, ca: true });
  const certIntermedio = certificado({ sujeto: "Intermedia", emisor: "Raiz", publica: intermedia, firma: raiz, ca: true, oid: "1.2.840.113635.100.6.2.1" });
  const certHoja = certificado({ sujeto: "Hoja", emisor: "Intermedia", publica: hoja, firma: intermedia, ca: false, oid: "1.2.840.113635.100.6.11.1" });
  const x5c = [certHoja, certIntermedio, certRaiz].map((c) => c.toString("base64"));

  function firmar(carga: Record<string, unknown>): string {
    const cuerpo = `${b64({ alg: "ES256", x5c })}.${b64(carga)}`;
    return `${cuerpo}.${createSign("SHA256").update(cuerpo).sign({ key: hoja.pem, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
  }
  return { raiz: certRaiz, firmar };
}

/** Cambia la carga y conserva la firma original. */
export function manipular(jws: string, cambios: Record<string, unknown>): string {
  const [cabecera, carga, firma] = jws.split(".");
  return `${cabecera}.${b64({ ...JSON.parse(Buffer.from(carga!, "base64url").toString()), ...cambios })}.${firma}`;
}
