/**
 * meetScript — el programa que el mentor pega en su cuenta de Google
 * (script.google.com). Cada hora mira su agenda, toma las notas de Gemini de
 * sus sesiones uno a uno y las manda a Polaris.
 *
 * Privacidad: solo sale de Google una cita que (1) se llama como una sesión y
 * (2) tiene exactamente un invitado de fuera. Citas personales y reuniones de
 * equipo no se leen ni se envían.
 *
 * `que`: un mentor manda sesiones; un closer, llamadas de venta. Solo cuentan como venta las citas
 * que lo dicen en el título: «consulta» o «llamada» a secas podrían ser personales.
 */
export function meetScript(url: string, anonKey: string, token: string, que: { sesiones: boolean; ventas: boolean } = { sesiones: true, ventas: false }): string {
  return `// Polaris: envía tus sesiones uno a uno a la app. No compartas este texto.
var URL_POLARIS = ${JSON.stringify(url)};
var LLAVE = ${JSON.stringify(anonKey)};
var ENLACE = ${JSON.stringify(token)};
var ES_SESION = /one\\s*to\\s*one|1\\s*:\\s*1|uno\\s*a\\s*uno|mentor[ií]a|sesi[oó]n con/i;
var ES_VENTA = /\\bventas?\\b|polaris/i;
var MANDA_SESIONES = ${que.sesiones}, MANDA_VENTAS = ${que.ventas};
var ES_NOTAS = /notas de gemini|notes by gemini|transcrip/i;

// Ejecuta esta función una sola vez.
function conectar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('revisar').timeBased().everyHours(1).create();
  revisar();
}

function revisar() {
  var ahora = new Date();
  var guardado = PropertiesService.getScriptProperties();
  var enviados = 0, pagina = null;
  do {
    var r = Calendar.Events.list('primary', {
      timeMin: new Date(ahora.getTime() - 45 * 86400000).toISOString(),
      timeMax: ahora.toISOString(), singleEvents: true, orderBy: 'startTime', maxResults: 250, pageToken: pagina
    });
    (r.items || []).forEach(function (cita) {
      var titulo = cita.summary || '', sesion = MANDA_SESIONES && ES_SESION.test(titulo);
      var venta = MANDA_VENTAS && ES_VENTA.test(titulo) && (!sesion || /\\bventas?\\b/i.test(titulo));
      if (enviados >= 10 || !(sesion || venta)) return;
      var fuera = (cita.attendees || []).filter(function (a) {
        return !a.resource && !/@polarisgrowthinstitute\\.com$/i.test(a.email || '') && !a.self;
      });
      if (fuera.length !== 1) return;
      (cita.attachments || []).forEach(function (adjunto) {
        var id = adjunto.fileId;
        if (enviados >= 10 || !id || !ES_NOTAS.test(adjunto.title || '') || guardado.getProperty(id)) return;
        try {
          var archivo = DriveApp.getFileById(id);
          if (archivo.getMimeType() !== 'application/vnd.google-apps.document') return;
          // Gemini sigue escribiendo un rato después de colgar.
          if (ahora - archivo.getLastUpdated() < 30 * 60000) return;
          var texto = leer(id);
          if (texto.length < 800) return;
          var nombre = archivo.getName();
          var f = /(\\d{4})\\/(\\d\\d)\\/(\\d\\d) (\\d\\d:\\d\\d) GMT([+-]\\d\\d:\\d\\d)/.exec(nombre);
          enviar({
            file_id: id, venta: venta, title: cita.summary, email: fuera[0].email, text: texto,
            started_at: f ? f[1] + '-' + f[2] + '-' + f[3] + 'T' + f[4] + ':00' + f[5] : cita.start.dateTime
          });
          guardado.setProperty(id, '1');
          enviados++;
        } catch (e) { console.log('Se intentará de nuevo: ' + e); }
      });
    });
    pagina = r.nextPageToken;
  } while (pagina && enviados < 10);
  enviar({ latido: true });
}

function leer(id) {
  var partes = [];
  (function bajar(pestanas) {
    pestanas.forEach(function (p) {
      partes.push(p.asDocumentTab().getBody().getText());
      bajar(p.getChildTabs());
    });
  })(DocumentApp.openById(id).getTabs());
  return partes.join('\\n\\n').trim();
}

function enviar(datos) {
  datos.action = 'meet';
  var r = UrlFetchApp.fetch(URL_POLARIS, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + LLAVE, apikey: LLAVE, 'x-meet-token': ENLACE },
    payload: JSON.stringify(datos)
  });
  if (r.getResponseCode() !== 200) throw new Error('Polaris respondió ' + r.getResponseCode());
}
`;
}
