// Arma el .docx a mano (OOXML + zip): no hay que instalar nada.
import { readFileSync, writeFileSync } from 'node:fs'; import { crc32, deflateRawSync } from 'node:zlib';
import * as C from './contenido.mjs';
const [, , salida] = process.argv, AZUL = '1C2854', DORADO = 'E5BC44', GRIS = '555B6E', CLARO = 'EEF1F7', LINEA = 'BFC5D3';
const x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"([^"]*)"/g, '“$1”');
const t = (s, { b, i, color, tam } = {}) => `<w:r><w:rPr>${b ? '<w:b/>' : ''}${i ? '<w:i/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}${tam ? `<w:sz w:val="${tam}"/>` : ''}</w:rPr>${x(s).split(/(?<=\d)-(?=\d)/).map((q) => `<w:t xml:space="preserve">${q}</w:t>`).join('<w:noBreakHyphen/>')}</w:r>`;
const p = (dentro, { estilo, antes, despues, sigue, lista, centro, pagina } = {}) => `<w:p><w:pPr>${estilo ? `<w:pStyle w:val="${estilo}"/>` : ''}${sigue ? '<w:keepNext/>' : ''}${pagina ? '<w:pageBreakBefore/>' : ''}${lista ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${lista}"/></w:numPr>` : ''}${antes !== undefined || despues !== undefined ? `<w:spacing${antes !== undefined ? ` w:before="${antes}"` : ''}${despues !== undefined ? ` w:after="${despues}"` : ''}/>` : ''}${centro ? '<w:jc w:val="center"/>' : ''}</w:pPr>${dentro}</w:p>`;
let id = 100;
/** Control que en papel se circula y en Word se escoge de una lista. */
const lista = (muestra, opciones, titulo) => `<w:sdt><w:sdtPr><w:alias w:val="${x(titulo).slice(0, 60)}"/><w:id w:val="${++id}"/><w:dropDownList>${opciones.map((o) => `<w:listItem w:displayText="${o}" w:value="${o}"/>`).join('')}</w:dropDownList></w:sdtPr><w:sdtContent>${t(muestra, { b: true, color: AZUL })}</w:sdtContent></w:sdt>`;
const casilla = (titulo) => `<w:sdt><w:sdtPr><w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic"/></w:rPr><w:alias w:val="${titulo}"/><w:id w:val="${++id}"/><w14:checkbox><w14:checked w14:val="0"/><w14:checkedState w14:val="2612" w14:font="MS Gothic"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic" w:hint="eastAsia"/></w:rPr><w:t>☐</w:t></w:r></w:sdtContent></w:sdt>`;
const celda = (ancho, dentro, { fondo, medio } = {}) => `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>${fondo ? `<w:shd w:val="clear" w:color="auto" w:fill="${fondo}"/>` : ''}${medio ? '<w:vAlign w:val="center"/>' : ''}</w:tcPr>${dentro}</w:tc>`;
const fila = (celdas, { cabeza, alto } = {}) => `<w:tr><w:trPr><w:cantSplit/>${alto ? `<w:trHeight w:val="${alto}" w:hRule="atLeast"/>` : ''}${cabeza ? '<w:tblHeader/>' : ''}</w:trPr>${celdas.join('')}</w:tr>`;
const tabla = (anchos, filas, titulo) => `<w:tbl><w:tblPr><w:tblW w:w="${anchos.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="${LINEA}"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0020" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/><w:tblCaption w:val="${x(titulo)}"/></w:tblPr><w:tblGrid>${anchos.map((a) => `<w:gridCol w:w="${a}"/>`).join('')}</w:tblGrid>${filas.join('')}</w:tbl>`;
const cabeza = (anchos, textos) => fila(textos.map((s, i) => celda(anchos[i], p(t(s, { b: true, color: 'FFFFFF' }), { estilo: 'Celda', sigue: true }), { fondo: AZUL })), { cabeza: true });
const vacia = p('', { estilo: 'Celda' });

const A = [5560, 1500, 3020], NUMEROS = ['1', '2', '3', '4', '5'];
const tablaPuntos = (puntos, titulo) => tabla(A, [cabeza(A, ['Qué mirar', 'Nota', 'Comentario']), ...puntos.map(([que, donde, pregunta]) => fila([
  celda(A[0], p(t(que, { b: true, color: AZUL }), { estilo: 'Celda' }) + p(t(donde, { color: GRIS }), { estilo: 'Celda' }) + p(t(pregunta), { estilo: 'Celda' })),
  celda(A[1], p(lista('1  2  3  4  5', NUMEROS, 'Nota: ' + que), { estilo: 'Celda', centro: true }), { medio: true }),
  celda(A[2], vacia),
]))], titulo);
const D = [5560, 1500, 3020];

const cuerpo = [
  p(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1676400" cy="${Math.round(1676400 * 200 / 458)}"/><wp:docPr id="1" name="Logo" descr="Departamento de Salud, Gobierno de Puerto Rico"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1676400" cy="${Math.round(1676400 * 200 / 458)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, { despues: 120 }),
  p(t('Qué mirar al hacer la simulación'), { estilo: 'Title' }),
  p(t('Guía para el equipo que evalúa el Simulador de Respuesta a Sobredosis'), { estilo: 'Subtitle' }),
  p(t('Use esta guía mientras hace los casos. Lo que se evalúa es el simulador, no a usted: si enseña lo correcto, si se ve y se oye como debe ser y si trata a la persona con respeto.')),
  p(t('Simulador: ', { b: true }) + `<w:hyperlink r:id="rSitio"><w:r><w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr><w:t>${C.ENLACE}</w:t></w:r></w:hyperlink>`),
  tabla([3360, 3360, 3360], [fila(['Su función en el equipo', 'Fecha', 'iPhone, Android o computadora'].map((s) => celda(3360, p(t(s, { b: true, color: AZUL }), { estilo: 'Celda' }) + vacia, { fondo: CLARO })), { alto: 760 })], 'Datos de la evaluación'),
  p(t('Antes de empezar'), { estilo: 'Heading1' }),
  ...C.ANTES.map(([s]) => p(t(s), { estilo: 'ListParagraph', lista: 1 })),
  p(t('Si no puede hacer los cuatro casos, haga el 3 y el 4: ahí están los puntos más delicados.', { b: true }), { antes: 80 }),
  p(t('Cómo puntuar'), { estilo: 'Heading1' }),
  p(C.ESCALA.map(([n, s], i) => t(n, { b: true, color: AZUL }) + t(' ' + s + (i < 4 ? '   ' : ''))).join('')),
  p(t('En papel, circule el número. En Word, haga clic en los números y escoja uno de la lista. Si pone 1 o 2, escriba qué hay que cambiar. Deje como está lo que no haya visto. No escriba datos de pacientes ni de otras personas.')),
  ...C.GRUPOS.flatMap((g, i) => [
    p(t(g.titulo), { estilo: 'Heading1', pagina: i === 0 }), p(t(g.nota), { sigue: true }), tablaPuntos(g.puntos, g.titulo),
    ...(g.repetir ? [p(t(g.repetir[0] + ' ', { b: true }) + t(g.repetir[1]), { antes: 200, sigue: true }), tablaPuntos(g.puntosRepetir, g.titulo + ', repetición')] : []),
  ]),
  p(t('Lo que el equipo tiene que confirmar'), { estilo: 'Heading1' }),
  p(t('El simulador ya funciona así. Son decisiones clínicas o legales que hay que confirmar antes de usarlo con el público.'), { sigue: true }),
  tabla(D, [cabeza(D, ['Cómo funciona hoy', '¿De acuerdo?', 'Comentario']), ...C.DECISIONES.map(([que, pregunta]) => fila([
    celda(D[0], p(t(que, { b: true, color: AZUL }), { estilo: 'Celda' }) + p(t(pregunta), { estilo: 'Celda' })),
    celda(D[1], p(lista('Sí    No', ['Sí', 'No', 'Hay que discutirlo'], 'De acuerdo'), { estilo: 'Celda', centro: true }), { medio: true }),
    celda(D[2], vacia)], { alto: 800 }))], 'Decisiones por confirmar'),
  p(t('Conclusión'), { estilo: 'Heading1' }),
  p(t('¿Está listo para usarse con el público?', { b: true }), { sigue: true }),
  p(C.LISTO.map((s) => casilla(s) + t(' ' + s + '        ')).join(''), { sigue: true }),
  p(t('Los tres cambios más importantes', { b: true }), { sigue: true, antes: 120 }),
  tabla([600, 9480], [1, 2, 3].map((n) => fila([celda(600, p(t(String(n), { b: true, color: AZUL }), { estilo: 'Celda', centro: true, sigue: n < 3 }), { fondo: CLARO }), celda(9480, p('', { estilo: 'Celda', sigue: n < 3 }))], { alto: 700 })), 'Los tres cambios más importantes'),
  p(t('Cuando termine, guarde el documento y devuélvalo a quien se lo envió. Gracias por su tiempo.'), { antes: 200 }),
].join('');

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" mc:Ignorable="w14"';
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const estilo = (k, nombre, ppr, rpr, { base = 'Normal', sigue = 'Normal' } = {}) => `<w:style w:type="paragraph" w:styleId="${k}"><w:name w:val="${nombre}"/>${k === 'Normal' ? '' : `<w:basedOn w:val="${base}"/><w:next w:val="${sigue}"/>`}<w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
const partes = {
  '[Content_Types].xml': X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
  '_rels/.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="r2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
  'docProps/core.xml': X + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Qué mirar al hacer la simulación</dc:title><dc:creator>División de Salud Pública para la Prevención de Sobredosis por Sustancias Psicoactivas</dc:creator><dc:language>es-PR</dc:language></cp:coreProperties>',
  'word/_rels/document.xml.rels': X + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rEstilos" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rAjustes" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rPie" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/><Relationship Id="rLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/><Relationship Id="rSitio" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${C.ENLACE}" TargetMode="External"/></Relationships>`,
  'word/settings.xml': X + `<w:settings ${NS}><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
  'word/numbering.xml': X + `<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="400" w:hanging="400"/></w:pPr><w:rPr><w:b/><w:color w:val="${AZUL}"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
  'word/styles.xml': X + `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="es-PR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/></w:tblPr></w:style>'
    + `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="1F4E9E"/><w:u w:val="single"/></w:rPr></w:style>`
    + estilo('Title', 'Title', '<w:keepNext/><w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/>', `<w:b/><w:color w:val="${AZUL}"/><w:sz w:val="48"/><w:szCs w:val="48"/>`)
    + estilo('Subtitle', 'Subtitle', `<w:pBdr><w:bottom w:val="single" w:sz="18" w:space="8" w:color="${DORADO}"/></w:pBdr><w:spacing w:before="0" w:after="200"/>`, `<w:color w:val="${GRIS}"/><w:sz w:val="26"/><w:szCs w:val="26"/>`)
    + estilo('Heading1', 'heading 1', '<w:keepNext/><w:keepLines/><w:spacing w:before="320" w:after="80" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="0"/>', `<w:b/><w:color w:val="${AZUL}"/><w:sz w:val="30"/><w:szCs w:val="30"/>`)
    + estilo('ListParagraph', 'List Paragraph', '<w:spacing w:after="60"/>', '', { sigue: 'ListParagraph' })
    + estilo('Celda', 'Celda', '<w:spacing w:before="0" w:after="20" w:line="247" w:lineRule="auto"/>', '', { sigue: 'Celda' })
    + estilo('Footer', 'footer', '<w:tabs><w:tab w:val="right" w:pos="10080"/></w:tabs><w:spacing w:after="0"/>', `<w:color w:val="${GRIS}"/><w:sz w:val="18"/><w:szCs w:val="18"/>`) + '</w:styles>',
  'word/footer1.xml': X + `<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>${t('Simulador de Respuesta a Sobredosis · Guía del equipo')}<w:r><w:tab/></w:r>${t('Página ')}<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>${t(' de ')}<w:fldSimple w:instr=" NUMPAGES "><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`,
  'word/document.xml': X + `<w:document ${NS}><w:body>${cuerpo}<w:sectPr><w:footerReference w:type="default" r:id="rPie"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1000" w:right="1080" w:bottom="1000" w:left="1080" w:header="600" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  'word/media/logo.png': readFileSync(new URL('./logo.png', import.meta.url)),
};
// Zip mínimo, sin entradas de carpeta.
const trozos = [], central = []; let pos = 0;
for (const [nombre, dato] of Object.entries(partes)) {
  const d = Buffer.isBuffer(dato) ? dato : Buffer.from(dato, 'utf8'), z = deflateRawSync(d), n = Buffer.from(nombre), c = Buffer.alloc(26);
  c.writeUInt16LE(20, 0); c.writeUInt16LE(0x800, 2); c.writeUInt16LE(8, 4); c.writeUInt16LE(0, 6); c.writeUInt16LE(0x5d9b, 8); c.writeUInt32LE(crc32(d), 10); c.writeUInt32LE(z.length, 14); c.writeUInt32LE(d.length, 18); c.writeUInt16LE(n.length, 22); c.writeUInt16LE(0, 24);
  trozos.push(Buffer.from('PK\x03\x04'), c, n, z);
  const f = Buffer.alloc(14); f.writeUInt32LE(pos, 10);
  central.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), c, f, n); pos += 30 + n.length + z.length;
}
const cd = Buffer.concat(central), fin = Buffer.alloc(22), k = Object.keys(partes).length; fin.write('PK\x05\x06', 'latin1'); fin.writeUInt16LE(k, 8); fin.writeUInt16LE(k, 10); fin.writeUInt32LE(cd.length, 12); fin.writeUInt32LE(pos, 16);
writeFileSync(salida, Buffer.concat([...trozos, cd, fin])); console.log(salida, pos + cd.length + 22, 'bytes');
