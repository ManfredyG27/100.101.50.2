let base = [];
const $ = (id) => document.getElementById(id);
const safe = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const keys = ["post", "smart", "kit", "multi"],
  scopeKeys = ["post", "smart", "kit"],
  names = {
    post: "Postpago",
    smart: "Smartphones",
    kit: "Kit / barras",
    multi: "Multiproducto",
  };
let advances = {};
try {
  advances = JSON.parse(localStorage.getItem("f2f-avances-2026") || "{}");
} catch {}
let selected = null;
const channels = [...new Set(base.map((x) => x.canal))];
let activeChannel = channels[0];
$("channel").innerHTML = channels
  .map((x) => `<option>${safe(x)}</option>`)
  .join("");
$("channel").value = activeChannel;
$("total").textContent = base.length;
$("channels").textContent = channels.length;
$("pairs").textContent = new Set(base.map((x) => x.canal + "|" + x.llave)).size;
function goals(x) {
  return scopeKeys.filter((k) => Number(x[k]) > 0);
}
function attainmentTotals(rows) {
  let goal = 0;
  let progress = 0;
  for (const row of rows) {
    for (const key of goals(row)) {
      goal += Number(row[key]);
      progress += actual(row, key);
    }
  }
  return { goal, progress };
}
function metrics(x) {
  return keys.filter((k) => Number(x[k]) > 0);
}
function actual(x, k) {
  return Math.max(0, Number(advances[x.id]?.[k] || 0));
}
function trafficIndicator(x, k) {
  const goal = Number(x[k]);
  if (!keys.includes(k) || goal <= 0) return "";

  const progress = actual(x, k);
  const attainment = (progress / goal) * 100;
  if (k === "multi") {
    const opened = progress >= 30;
    const label = opened ? "Llave abierta para Gif-card" : "Llave no abierta";
    return `
      <span class="traffic-light traffic-light--${opened ? "green" : "red"}">
        <i aria-hidden="true"></i>
        ${label} · ${formatPercent(attainment)}
      </span>
    `;
  }

  const status =
    attainment >= 100 ? "green" : attainment >= 80 ? "yellow" : "red";
  const labels = {
    green: "Meta alcanzada",
    yellow: "Cerca de la meta",
    red: "Por debajo de la meta",
  };
  const indicatorText = `${labels[status]} · ${formatPercent(attainment)}`;

  return `
    <span class="traffic-light traffic-light--${status}">
      <i aria-hidden="true"></i>
      ${indicatorText}
    </span>
  `;
}
function formatPercent(value) {
  return `${Math.round(Number(value))}%`;
}
function pct(x) {
  const { goal, progress } = attainmentTotals([x]);
  return goal ? (progress / goal) * 100 : 0;
}
function format(x) {
  return formatPercent(pct(x));
}
function save() {
  localStorage.setItem("f2f-avances-2026", JSON.stringify(advances));
}
function filters() {
  const c = $("channel").value,
    q = $("search").value.trim().toLocaleLowerCase(),
    key = $("key").value;
  return base.filter(
    (x) =>
      (!c || x.canal === c) &&
      (!key || String(x.llave) === key) &&
      (!q ||
        [x.nombre, x.codigo, x.region, x.grupo].some((v) =>
          String(v ?? "")
            .toLocaleLowerCase()
            .includes(q),
        )),
  );
}
function updateKeys() {
  const c = $("channel").value,
    old = $("key").value,
    values = [
      ...new Set(
        base.filter((x) => !c || x.canal === c).map((x) => String(x.llave)),
      ),
    ].sort((a, b) => Number(a) - Number(b));
  $("key").innerHTML =
    '<option value="">Todas las llaves</option>' +
    values
      .map((v) => `<option value="${safe(v)}">Llave ${safe(v)}</option>`)
      .join("");
  if (values.includes(old)) $("key").value = old;
}
function openDuel(id) {
  const participant = base.find((r) => r.id === id);
  if (!participant) return;

  $("duelDialogContent").innerHTML = duelContent(participant);
  $("duelDialog").showModal();
}
function render() {
  renderTabs();
  renderRanking();
  const a = filters();
  $("count").textContent = `Mostrando ${a.length} participantes`;
  $("rows").innerHTML = a
    .map(
      (x) =>
        `<tr><td><span class="badge">${safe(x.llave)}</span></td><td><b>${safe(x.nombre)}</b><br><span class="tiny">${safe(x.canal)}</span></td><td>${safe(x.codigo || "—")}</td><td>${safe(x.region || "—")}<br><span class="tiny">${safe(x.grupo || "")}</span></td><td>${metrics(
          x,
        )
          .map((k) => `${names[k]}: ${x[k]}`)
          .join("<br>")}</td><td>${metrics(x)
          .map((k) => `${names[k]}: ${actual(x, k)}`)
          .join(
            "<br>",
          )}</td><td><b>${format(x)}</b></td><td>Q${x.premio.toLocaleString("es-GT")}</td><td><button data-id="${safe(x.id)}">Ver duelo</button></td></tr>`,
    )
    .join("");
  $("rows")
    .querySelectorAll("button")
    .forEach((b) =>
      b.addEventListener("click", () => openDuel(b.dataset.id)),
    );
}
function duelContent(x) {
  const opponents = base.filter(
    (r) =>
      r.canal === x.canal &&
      String(r.llave) === String(x.llave) &&
      r.id !== x.id,
  );
  const group = [x, ...opponents];
  let winner = null;

  if (group.length > 1 && group.every(hasData)) {
    const sorted = [...group].sort((a, b) => pct(b) - pct(a));
    if (Math.abs(pct(sorted[0]) - pct(sorted[1])) >= 0.000001) {
      winner = sorted[0].id;
    }
  }

  function card(r) {
    if (!r) {
      return '<div class="fighter">Sin contrincante asignado</div>';
    }

    return `
      <div class="fighter">
        <span class="badge">Llave ${safe(r.llave)}</span>
        <h3>${safe(r.nombre)}</h3>
        <p class="tiny">${safe(r.canal)} · ${safe(r.region || r.grupo || "")}</p>
        <h2>${format(r)}</h2>
        <div class="bar">
          <i style="width:${Math.min(100, pct(r))}%"></i>
        </div>
        <p>
          ${
            winner === r.id
              ? '<span class="win">Líder provisional</span>'
              : '<span class="tiny">Alcance general</span>'
          }
        </p>
        <p class="${hasData(r) ? "win" : "muted"}">
          ${
            hasData(r)
              ? "Avances del alcance registrados"
              : "Sin avances del alcance"
          }
        </p>
        <div class="editgrid">
          ${metrics(r)
            .map(
              (k) => `
                <label>
                  ${names[k]} · ${k === "multi" ? "30 Prod." : `Meta ${r[k]}`}
                  <input type="number" value="${actual(r, k)}" readonly aria-readonly="true" tabindex="-1">
                  ${trafficIndicator(r, k)}
                </label>
              `,
            )
            .join("")}
        </div>
      </div>
    `;
  }

  return `
    <h2>Duelo · ${safe(x.canal)} · Llave ${safe(x.llave)}</h2>
    <div class="versus${group.length === 3 ? " versus-three" : ""}">
      ${
        group.length === 3
          ? group.map(card).join("")
          : `${card(x)}<div class="vs">VS</div>${card(opponents[0])}`
      }
    </div>
    ${
      group.length > 3
        ? `<p class="notice">Esta llave tiene ${group.length} participantes. Se muestra el primer rival.</p>`
        : ""
    }
    <p class="tiny" style="margin-top:20px;">
      Información de consulta. Los resultados no pueden modificarse desde esta sección.
    </p>
  `;
}
function detail() {
  const participant = base.find(
    (r) => r.id === selected && r.canal === activeChannel,
  );
  if (!participant) {
    clearDetail();
    return;
  }
  $("detail").innerHTML = duelContent(participant);
}
function clearDetail() {
  selected = null;
  $("detail").innerHTML = `
    <h2>Duelo Face to Face</h2>
    <p class="muted">
      Selecciona «Ver duelo» en la tabla para comparar participantes y
      revisar sus avances.
    </p>
  `;
}
$("closeDuelDialog").addEventListener("click", () => $("duelDialog").close());
$("duelDialog").addEventListener("click", (event) => {
  if (event.target === $("duelDialog")) $("duelDialog").close();
});
function setupMainTabs() {
  const tabs = Array.from($("mainNav").querySelectorAll('[role="tab"]'));

  function activate(tab) {
    tabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle("active", active);
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
      $(item.getAttribute("aria-controls")).hidden = !active;
    });
    $(tab.getAttribute("aria-controls")).scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activate(tab));
    tab.addEventListener("keydown", (event) => {
      let nextIndex;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft")
        nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      else return;

      event.preventDefault();
      tabs[nextIndex].focus();
      activate(tabs[nextIndex]);
    });
  });
}
$("channel").addEventListener("change", () => {
  if ($("channel").value !== activeChannel) clearDetail();
  activeChannel = $("channel").value;
  $("key").value = "";
  updateKeys();
  render();
});
$("rankMode").addEventListener("change", renderRanking);
$("rankExport").addEventListener("click", exportRanking);
$("search").addEventListener("input", render);
$("key").addEventListener("change", render);
$("reset").addEventListener("click", () => {
  if (cloudOnline) { alert("Para restablecer avances en D1, importa un Excel actualizado con autorización."); return; }
  if (confirm("¿Borrar todos los avances guardados en este navegador?")) {
    advances = {};
    save();
    persistDataUpdatedAt(new Date());
    render();
    if (selected) detail();
  }
});
$("export").addEventListener("click", () => {
  const cols = [
    "canal",
    "llave",
    "codigo",
    "nombre",
    "grupo",
    "region",
    "post",
    "smart",
    "kit",
    "multi",
  ];
  const lines = [
    cols.join(",") +
      ",avance_post,avance_smart,avance_kit,avance_multi,cumplimiento",
  ];
  for (const r of filters()) {
    const vals = [
      ...cols.map((k) => r[k] ?? ""),
      ...keys.map((k) => actual(r, k)),
      format(r),
    ];
    lines.push(
      vals.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(","),
    );
  }
  const blob = new Blob(["﻿" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = "face_to_face_2026.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
const categoryGroups = [
  {
    title: "Vendedores General",
    channels: [
      { value: "Asesores CVC", label: "Asesores CVC" },
      { value: "Vendedores y POS PDV", label: "Vendedores y POS PDV" },
    ],
  },
  {
    title: "Vendedores Postpago",
    channels: [
      { value: "Call Center", label: "Call Center" },
      { value: "Satelite y Venta Remota", label: "Satélite y Venta Remota" },
      { value: "Promotores Pospago", label: "Promotores Postpago" },
    ],
  },
  {
    title: "Supervisión distribuidores",
    channels: [
      { value: "Supervisores Dist", label: "Supervisores Dist" },
      { value: "Jefes Operativos", label: "Jefes Operativos" },
    ],
  },
  {
    title: "Supervisión Claro",
    channels: [
      { value: "Supervisores Jr", label: "Supervisores Jr" },
      { value: "Supervisor Claro", label: "Supervisores Claro" },
    ],
  },
];
function renderTabs() {
  const groupedChannels = new Set(
    categoryGroups.flatMap((group) => group.channels.map(({ value }) => value)),
  );
  const groups = sessionRole === 'vendedor' ? categoryGroups.slice(0,2) : [...categoryGroups];
  const otherChannels = channels
    .filter((channel) => !groupedChannels.has(channel))
    .map((value) => ({ value, label: value }));
  if (otherChannels.length && sessionRole !== 'vendedor') {
    groups.push({ title: "Otras categorías", channels: otherChannels });
  }
  $("tabs").innerHTML = groups
    .map(({ title, channels: groupChannels }) => {
      const buttons = groupChannels
        .filter(({ value }) => channels.includes(value))
        .map(
          ({ value, label }) =>
            `<button type="button" class="tab ${value === activeChannel ? "active" : ""}" data-channel="${safe(value)}" aria-pressed="${value === activeChannel}">${safe(label)}</button>`,
        )
        .join("");
      return buttons
        ? `<section class="category-group"><h3>${safe(title)}</h3><div class="category-buttons">${buttons}</div></section>`
        : "";
    })
    .join("");
  $("tabs")
    .querySelectorAll("button")
    .forEach((b) =>
      b.addEventListener("click", () => {
        if (b.dataset.channel !== activeChannel) clearDetail();
        activeChannel = b.dataset.channel;
        $("channel").value = activeChannel;
        $("key").value = "";
        $("search").value = "";
        updateKeys();
        render();
      }),
    );
}
function hasData(r) {
  return goals(r).some((k) =>
    Object.prototype.hasOwnProperty.call(advances[r.id] || {}, k),
  );
}
function outcomes() {
  const arr = base;
  const groups = new Map();
  arr.forEach((r) => {
    const key = JSON.stringify([r.canal, String(r.llave)]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  });
  const result = new Map();
  for (const [key, group] of groups) {
    if (group.length < 2) {
      group.forEach((r) => result.set(r.id, "Sin rival"));
      continue;
    }
    if (!group.every(hasData)) {
      group.forEach((r) => result.set(r.id, "Pendiente"));
      continue;
    }
    const sorted = [...group].sort((a, b) => pct(b) - pct(a));
    const top = pct(sorted[0]);
    const tied = sorted.filter((r) => Math.abs(pct(r) - top) < 0.000001);
    group.forEach((r) =>
      result.set(
        r.id,
        tied.length > 1 && tied.includes(r)
          ? "Empate"
          : r.id === sorted[0].id
            ? "Ganador provisional"
            : "No ganador",
      ),
    );
  }
  return { arr, result, groups };
}
function ranked() {
  const { arr, result, groups } = outcomes();
  const sorted = [...arr].sort(
    (a, b) =>
      pct(b) - pct(a) ||
      a.canal.localeCompare(b.canal, "es") ||
      Number(a.llave) - Number(b.llave),
  );
  return { arr, result, groups, sorted };
}
function renderRanking() {
  const { arr, result, groups, sorted } = ranked();
  const winners = sorted.filter(
    (r) => result.get(r.id) === "Ganador provisional",
  );
  const pending = [...groups.values()].filter(
    (g) => g.length < 2 || !g.every(hasData),
  ).length;
  const ties = [...groups.values()].filter(
    (g) =>
      g.length > 1 &&
      g.every(hasData) &&
      g.filter((r) => Math.abs(pct(r) - Math.max(...g.map(pct))) < 0.000001)
        .length > 1,
  ).length;
  $("rankStats").innerHTML = [
    ["Participantes", arr.length],
    ["Categorías", new Set(arr.map((r) => r.canal)).size],
    ["Llaves", groups.size],
    ["Ganadores provisionales", winners.length],
    ["Llaves pendientes", pending],
    ["Empates", ties],
  ]
    .map(
      ([label, val]) =>
        `<div class="card compact"><small>${label}</small><strong>${val}</strong></div>`,
    )
    .join("");
  const mode = $("rankMode").value;
  const rows = sorted.filter((r) => {
    const state = result.get(r.id);
    if (mode === "winners") return state === "Ganador provisional";
    if (mode === "ties") return state === "Empate";
    if (mode === "nonWinners")
      return !["Ganador provisional", "Empate"].includes(state);
    return true;
  });
  const positions = new Map(sorted.map((r, i) => [r.id, i + 1]));
  $("rankHead").innerHTML =
    "<tr><th>Posición</th><th>Categoría</th><th>Llave</th><th>Nombre</th><th>Región / Distribuidor</th><th>Cumplimiento</th><th>Estado Face to Face</th><th>Gift Card</th><th>Duelo</th></tr>";
  $("rankRows").innerHTML = rows
    .map((r) => {
      const state = result.get(r.id);
      const position = positions.get(r.id);
      return `<tr><td class="${position === 1 ? "rankFirst" : ""}">${position}</td><td>${safe(r.canal)}</td><td>${safe(r.llave)}</td><td><b>${safe(r.nombre)}</b></td><td>${safe(r.region || "")} ${safe(r.grupo || "")}</td><td><b>${format(r)}</b></td><td><span class="${state === "Ganador provisional" ? "winnerBadge" : "pendingBadge"}">${safe(state)}</span></td><td>${state === "Ganador provisional" ? "Q" + r.premio.toLocaleString("es-GT") : "—"}</td><td><button data-id="${safe(r.id)}">Ver duelo</button></td></tr>`;
    })
    .join("");
  $("rankRows")
    .querySelectorAll("button")
    .forEach((b) =>
      b.addEventListener("click", () => openDuel(b.dataset.id)),
    );
  $("rankNote").textContent =
    {
      all: "Se muestran todos los participantes de todas las categorías, ordenados por alcance general.",
      winners: "Se muestran solo los ganadores provisionales por llave.",
      ties: "Se muestran solo los empates por llave.",
      nonWinners:
        "Se muestran quienes no son ganadores ni empates, incluidos duelos pendientes y participantes sin rival.",
    }[mode] ||
    "Se muestran todos los participantes de todas las categorías, ordenados por alcance general.";
}
function exportRanking() {
  const { sorted, result } = ranked();
  const rows = [
    [
      "Sección",
      "Posición",
      "Llave",
      "Código",
      "Nombre",
      "Cumplimiento",
      "Estado",
      "Premio",
    ],
  ];
  sorted.forEach((r, i) =>
    rows.push([
      r.canal,
      i + 1,
      r.llave,
      r.codigo || "",
      r.nombre,
      format(r),
      result.get(r.id),
      result.get(r.id) === "Ganador provisional" ? r.premio : 0,
    ]),
  );
  const csv =
    "﻿" +
    rows
      .map((row) =>
        row.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(","),
      )
      .join("\r\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "ranking_todas_las_categorias.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Importador local XLSX: ZIP/OOXML con APIs nativas del navegador, sin dependencias externas.
const initialBase = base.map((r) => ({ ...r }));
try {
  const saved = localStorage.getItem("f2f-participantes-2026");
  if (saved) {
    const arr = JSON.parse(saved);
    if (Array.isArray(arr) && arr.length) base = arr;
  }
} catch {}
const fields = [
  "canal",
  "llave",
  "codigo",
  "nombre",
  "grupo",
  "region",
  "post",
  "smart",
  "kit",
  "multi",
  "premio",
  "avance_post",
  "avance_smart",
  "avance_kit",
  "avance_multi",
];
function normalizeHeader(v) {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}
function parseCSV(text) {
  const rows = [];
  let row = [],
    val = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        val += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === ";")) {
      row.push(val);
      val = "";
    } else if (!quoted && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(val);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      val = "";
    } else val += c;
  }
  row.push(val);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}
function rowsToObjects(rows, sheetName) {
  if (!rows.length) return [];
  const headers = rows[0].map(normalizeHeader);
  if (!headers.includes("nombre") || !headers.includes("llave"))
    throw Error(`La hoja ${sheetName} debe tener columnas nombre y llave.`);
  return rows
    .slice(1)
    .filter((row) => row.some((v) => String(v ?? "").trim()))
    .map((row, i) => {
      const o = {};
      headers.forEach((key, j) => {
        if (fields.includes(key)) o[key] = row[j] ?? "";
      });
      o.canal = String(o.canal || sheetName).trim();
      return o;
    });
}
async function unzipXlsx(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  let pos = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
    if (view.getUint32(i, true) === 0x06054b50) {
      pos = i;
      break;
    }
  if (pos < 0) throw Error("El archivo no es un Excel XLSX válido.");
  const total = view.getUint16(pos + 10, true),
    central = view.getUint32(pos + 16, true),
    decoder = new TextDecoder(),
    files = {};
  let p = central;
  for (let i = 0; i < total; i++) {
    if (view.getUint32(p, true) !== 0x02014b50)
      throw Error("Directorio ZIP inválido");
    const method = view.getUint16(p + 10, true),
      size = view.getUint32(p + 20, true),
      nameLen = view.getUint16(p + 28, true),
      extra = view.getUint16(p + 30, true),
      comment = view.getUint16(p + 32, true),
      offset = view.getUint32(p + 42, true),
      name = decoder.decode(bytes.slice(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extra + comment;
    if (
      !name.startsWith("xl/") ||
      !(name.endsWith(".xml") || name.endsWith(".rels"))
    )
      continue;
    const n = view.getUint16(offset + 26, true),
      e = view.getUint16(offset + 28, true),
      start = offset + 30 + n + e;
    let chunk = bytes.slice(start, start + size);
    if (method === 8) {
      if (typeof DecompressionStream === "undefined")
        throw Error(
          "Tu navegador no permite descomprimir XLSX. Usa Chrome o Edge actualizado.",
        );
      const stream = new Blob([chunk])
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
      chunk = new Uint8Array(await new Response(stream).arrayBuffer());
    } else if (method !== 0) throw Error("Compresión XLSX no compatible");
    files[name] = decoder.decode(chunk);
  }
  return files;
}
function xml(doc) {
  return new DOMParser().parseFromString(doc, "application/xml");
}
function nodes(parent, name) {
  return Array.from(parent.getElementsByTagNameNS("*", name));
}
function attr(node, name) {
  return node?.getAttribute(name) || "";
}
async function readXlsx(file) {
  const files = await unzipXlsx(file);
  const workbook = xml(files["xl/workbook.xml"] || "");
  const rels = xml(files["xl/_rels/workbook.xml.rels"] || "");
  const relMap = {};
  nodes(rels, "Relationship").forEach(
    (r) => (relMap[attr(r, "Id")] = attr(r, "Target")),
  );
  const shared = files["xl/sharedStrings.xml"]
    ? nodes(xml(files["xl/sharedStrings.xml"]), "si").map((si) =>
        nodes(si, "t")
          .map((t) => t.textContent)
          .join(""),
      )
    : [];
  const result = [];
  for (const sheet of nodes(workbook, "sheet")) {
    const name = attr(sheet, "name");
    if (name === "INSTRUCCIONES") continue;
    const rid =
      sheet.getAttribute("r:id") ||
      sheet.getAttributeNS(
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
        "id",
      );
    const target = relMap[rid];
    if (!target) continue;
    const path = target.startsWith("/")
      ? target.slice(1)
      : target.startsWith("xl/")
        ? target
        : "xl/" + target.replace(/^\.\//, "");
    if (!files[path]) continue;
    const doc = xml(files[path]);
    const rows = [];
    for (const r of nodes(doc, "row")) {
      const cells = [];
      for (const c of nodes(r, "c")) {
        const col = (attr(c, "r").match(/^[A-Z]+/) || [""])[0];
        let idx = 0;
        for (const ch of col) idx = idx * 26 + ch.charCodeAt(0) - 64;
        idx--;
        const type = attr(c, "t"),
          v = nodes(c, "v")[0]?.textContent ?? "",
          inline = nodes(c, "is")[0];
        cells[idx] =
          type === "s"
            ? (shared[Number(v)] ?? "")
            : type === "inlineStr"
              ? nodes(inline, "t")
                  .map((n) => n.textContent)
                  .join("")
              : v;
      }
      rows.push(Array.from({ length: cells.length }, (_, i) => cells[i] ?? ""));
    }
    if (rows.length) result.push(...rowsToObjects(rows, name));
  }
  return result;
}
function validImport(objects) {
  if (!objects.length) throw Error("No se encontraron participantes.");
  const known = new Set(channels);
  const ids = new Set();
  const data = [],
    newAdv = {};
  for (let i = 0; i < objects.length; i++) {
    const r = objects[i];
    if (!r.nombre || !r.canal || !r.llave)
      throw Error(`Fila ${i + 2}: falta nombre, canal o llave.`);
    if (!known.has(r.canal))
      throw Error(
        `Fila ${i + 2}: sección desconocida «${r.canal}». Usa los nombres de las pestañas del formato.`,
      );
    const id = String(r.codigo || r.canal + "-" + i).trim();
    if (ids.has(id))
      throw Error(
        `Código repetido: ${id}. Cada participante debe tener código único.`,
      );
    ids.add(id);
    const x = {
      id,
      canal: r.canal,
      llave: String(r.llave),
      codigo: String(r.codigo || ""),
      nombre: String(r.nombre),
      grupo: String(r.grupo || ""),
      region: String(r.region || ""),
      premio:
        Number(r.premio) ||
        {
          "Supervisores Dist": 800,
          "Supervisores Jr": 800,
          "Supervisor Claro": 800,
          "Jefes Operativos": 1500,
        }[r.canal] ||
        500,
    };
    for (const k of keys) {
      const n = Number(r[k] || 0);
      if (!Number.isFinite(n) || n < 0)
        throw Error(`Meta inválida en ${r.nombre}: ${k}`);
      x[k] = n;
      const a = r["avance_" + k];
      if (a !== undefined && String(a).trim() !== "") {
        const v = Number(a);
        if (!Number.isSafeInteger(v) || v < 0)
          throw Error(`Avance inválido para ${r.nombre}: ${k}`);
        (newAdv[id] ??= {})[k] = v;
      }
    }
    data.push(x);
  }
  return { data, newAdv };
}
async function importFile() {
  const f = $("excelFile").files[0],
    status = $("importStatus");
  if (!f) {
    status.textContent = "Selecciona un archivo .xlsx o .csv.";
    return;
  }
  try {
    status.textContent = "Leyendo archivo…";
    let rows;
    if (f.name.toLowerCase().endsWith(".xlsx")) rows = await readXlsx(f);
    else if (f.name.toLowerCase().endsWith(".csv"))
      rows = rowsToObjects(
        parseCSV((await f.text()).replace(/^\ufeff/, "")),
        "",
      );
    else throw Error("Solo se aceptan archivos .xlsx o .csv.");
    const { data, newAdv } = validImport(rows);
    if (
      !confirm(
        `¿Reemplazar los ${base.length} participantes actuales por ${data.length} del archivo?`,
      )
    ) {
      status.textContent = "Carga cancelada.";
      return;
    }
    const keep = {};
    for (const r of data) {
      if (advances[r.id]) keep[r.id] = { ...advances[r.id] };
      if (newAdv[r.id]) keep[r.id] = { ...keep[r.id], ...newAdv[r.id] };
    }
    await uploadToCloud(data, keep);
    base = data;
    advances = keep;
    localStorage.setItem("f2f-participantes-2026", JSON.stringify(base));
    save();
    persistDataUpdatedAt(new Date());
    activeChannel = channels[0];
    $("channel").value = activeChannel;
    $("search").value = "";
    clearDetail();
    updateKeys();
    render();
    status.textContent = `Se cargaron ${data.length} participantes correctamente. Rankings actualizados.`;
  } catch (e) {
    status.textContent = "Error: " + e.message;
    console.error(e);
  }
}
$("importBtn").addEventListener("click", importFile);
$("restoreBase").addEventListener("click", () => {
  if (cloudOnline) {
    $("importStatus").textContent = "En modo nube, restaura los originales importando el Excel correspondiente.";
    return;
  }
  if (
    !confirm(
      "¿Restaurar la lista original de participantes? Se conservarán los avances de códigos coincidentes.",
    )
  )
    return;
  base = initialBase.map((r) => ({ ...r }));
  localStorage.removeItem("f2f-participantes-2026");
  clearDetail();
  activeChannel = channels[0];
  $("channel").value = activeChannel;
  updateKeys();
  render();
  persistDataUpdatedAt(new Date());
  $("importStatus").textContent = "Participantes originales restaurados.";
});

setupMainTabs();
updateKeys();
render();

// Sincronización D1: lectura pública y escritura protegida por token de administrador.
const API_URL = 'https://face-to-face-api.iphone-antonio27.workers.dev';
let sessionToken = null; let sessionRole = null;
let cloudOnline = false;
let dashboardSyncedAt = null;
let dashboardSyncError = null;
const DATA_UPDATED_AT_KEY = "f2f-datos-actualizados-2026";
function parseDataTimestamp(value) {
  if (!value) return null;
  const normalized = String(value).trim().replace(" ", "T");
  const timestamp = /(?:z|[+-]\d{2}:?\d{2})$/i.test(normalized)
    ? normalized
    : `${normalized}Z`;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date;
}
function showDataUpdatedAt(value) {
  const date = value instanceof Date ? value : parseDataTimestamp(value);
  if (!date) {
    $("headerUpdatedAt").textContent =
      "Última actualización de datos: no disponible";
    $("headerJoinDate").textContent = "Fecha de altas: no disponible";
    return;
  }

  const joinDate = new Date(date);
  joinDate.setDate(joinDate.getDate() - 1);
  $("headerUpdatedAt").textContent =
    `Última actualización de datos: ${date.toLocaleString("es-GT", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })}`;
  $("headerJoinDate").textContent = `Fecha de altas: ${joinDate.toLocaleDateString(
    "es-GT",
    { day: "2-digit", month: "2-digit", year: "numeric" },
  )}`;
}
function persistDataUpdatedAt(date) {
  localStorage.setItem(DATA_UPDATED_AT_KEY, date.toISOString());
  showDataUpdatedAt(date);
}
const storedDataUpdatedAt = localStorage.getItem(DATA_UPDATED_AT_KEY);
if (storedDataUpdatedAt) showDataUpdatedAt(storedDataUpdatedAt);
async function api(path, init = {}) {
  const response = await fetch(API_URL + path, {...init, headers:{...(init.headers||{}), ...(sessionToken?{'Authorization':'Bearer '+sessionToken}:{})}});
  const body = await response.json().catch(() => { throw Error('El Worker no devolvió JSON. Publica worker.js.'); });
  if (!response.ok) throw Error(body.error || `HTTP ${response.status}`);
  return body;
}
function cloudStatus(message) { $('cloudStatus').textContent = message; }
async function refreshCloud() {
  try {
    cloudStatus('Consultando Cloudflare D1…');
    const response = await api('/participantes');
    if (!Array.isArray(response.participantes)) throw Error('Respuesta inesperada del Worker');
    cloudOnline = true;
    dashboardSyncedAt = new Date();
    dashboardSyncError = null;
    const latestDataUpdatedAt = response.participantes.reduce((latest, row) => {
      const updatedAt = parseDataTimestamp(row.fecha_actualizacion);
      return updatedAt && (!latest || updatedAt > latest) ? updatedAt : latest;
    }, null);
    persistDataUpdatedAt(latestDataUpdatedAt || dashboardSyncedAt);
    if (!response.participantes.length) {
      cloudStatus('D1 conectada y vacía. Carga el Excel desde la pestaña de participantes.');
      renderDashboard();
      return;
    }
    base = response.participantes.map(row => {
      const {avance_post, avance_smart, avance_kit, avance_multi, fecha_actualizacion, ...participant} = row;
      return {...participant, premio:Number(participant.premio||500)};
    });
    advances = {};
    for (const row of response.participantes) {
      advances[row.id] = {};
      for (const k of keys) if (row['avance_'+k] !== null && row['avance_'+k] !== undefined) advances[row.id][k] = Number(row['avance_'+k]);
    }
    localStorage.setItem('f2f-participantes-2026',JSON.stringify(base));
    save();
    const available = [...new Set(base.map(x=>x.canal))];
    // Mantiene los botones de categorías originales y actualiza los canales de datos.
    channels.splice(0,channels.length,...available);
    activeChannel = available.includes(activeChannel)?activeChannel:available[0];
    $('channel').innerHTML=available.map(c=>`<option>${safe(c)}</option>`).join('');
    $('channel').value=activeChannel;
    $('total').textContent=base.length;
    $('channels').textContent=available.length;
    $('pairs').textContent=new Set(base.map(x=>x.canal+'|'+x.llave)).size;
    clearDetail(); updateKeys(); render();
    renderDashboard();
    cloudStatus(`D1 sincronizada: ${base.length} participantes.`);
  } catch(error) {
    cloudOnline=false;
    dashboardSyncError=error.message;
    if (!localStorage.getItem(DATA_UPDATED_AT_KEY)) showDataUpdatedAt(null);
    cloudStatus('Sin conexión a D1: '+error.message+'. Se muestran los datos locales.');
    renderDashboard();
  }
}
async function uploadToCloud(data, nextAdvances) {
  if (!cloudOnline) throw Error('No hay conexión con D1. Comprueba el Worker y presiona Actualizar D1.');
  if(sessionRole !== 'supervisor') throw Error('Solo supervisores pueden importar Excel.');
    const token=$('adminToken').value.trim();
  if (!token) throw Error('Introduce el token de administrador para cargar el Excel a D1.');
  const rows=data.map(r=>({...r,...Object.fromEntries(keys.map(k=>['avance_'+k, nextAdvances[r.id]?.[k] ?? null]))}));
  // Envía bloques para evitar límites de tamaño de solicitudes.
  for(let i=0;i<rows.length;i+=50){
    const response=await api('/participantes',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':token},body:JSON.stringify({participantes:rows.slice(i,i+50)})});
    if(response.guardados!==Math.min(50,rows.length-i))throw Error('No se confirmó el bloque '+(Math.floor(i/50)+1));
    $('importStatus').textContent=`Guardando en D1: ${Math.min(i+50,rows.length)} de ${rows.length}…`;
  }
  $('adminToken').value='';
}
$('cloudRefresh').addEventListener('click',()=>{if(sessionToken)refreshCloud();});
// La consulta a D1 comienza solamente después de autenticar.

// Dashboard PRO: solo lectura; utiliza los mismos datos y cálculos del ranking.
const dashKeys = scopeKeys;
function dashPct(value) {
  return formatPercent(value);
}
function dashRows() {
  return base.filter(
    (r) =>
      (!$("dashCanal").value || r.canal === $("dashCanal").value) &&
      (!$("dashRegion").value || (r.region || "") === $("dashRegion").value) &&
      (!$("dashGrupo").value || (r.grupo || "") === $("dashGrupo").value),
  );
}
function renderDashboard() {
  const ids = ["dashCanal", "dashRegion", "dashGrupo"];
  const fields = ["canal", "region", "grupo"];
  ids.forEach((id, i) => {
    const el = $(id);
    const old = el.value;
    const options = [
      ...new Set(base.map((r) => String(r[fields[i]] || "")).filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b, "es"));
    el.innerHTML =
      '<option value="">' +
      ["Todos", "Todas", "Todos"][i] +
      "</option>" +
      options
        .map((value) => `<option value="${safe(value)}">${safe(value)}</option>`)
        .join("");
    el.value = options.includes(old) ? old : "";
  });

  const rows = dashRows();
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify([row.canal, String(row.llave)]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  $("dashTotal").textContent = rows.length.toLocaleString("es-GT");
  const totals = attainmentTotals(rows);
  $("dashAverage").textContent = dashPct(
    totals.goal ? (totals.progress / totals.goal) * 100 : 0,
    2,
  );
  $("dashReached").textContent = rows.filter((row) => pct(row) >= 100).length;
  $("dashPairs").textContent = groups.size;
  $("dashSync").textContent = dashboardSyncError
    ? `Sin conexión a D1: ${dashboardSyncError}. Se muestran datos locales.`
    : dashboardSyncedAt
      ? `D1 sincronizada · ${dashboardSyncedAt.toLocaleTimeString("es-GT", { hour: "2-digit", minute: "2-digit" })}`
      : "Consultando D1…";

  $("dashBars").innerHTML = dashKeys
    .map((key) => {
      const eligible = rows.filter((row) => Number(row[key]) > 0);
      const goal = eligible.reduce((sum, row) => sum + Number(row[key]), 0);
      const progress = eligible.reduce((sum, row) => sum + actual(row, key), 0);
      const value = goal ? (progress / goal) * 100 : 0;
      return `<div class="dash-bar-row"><span>${safe(names[key])}</span><div class="dash-track"><div class="dash-fill" style="width:${Math.max(0, Math.min(100, value))}%"></div><b>${goal ? dashPct(value) : "N/A"}</b></div></div>`;
    })
    .join("");

  const leaders = [...rows].sort((a, b) => pct(b) - pct(a)).slice(0, 3);
  $("dashLeaders").innerHTML = leaders.length
    ? leaders
        .map(
          (row, index) =>
            `<div class="dash-leader"><span class="pro-medal">${["🥇","🥈","🥉"][index]}</span><span>${safe(row.nombre)}<br><small>${safe(row.canal)}</small></span><b>${dashPct(pct(row))}</b></div>`,
        )
        .join("")
    : "Sin participantes";

  let resolved = 0;
  let tied = 0;
  let pending = 0;
  let highlight = null;
  for (const group of groups.values()) {
    if (group.length < 2 || !group.every(hasData)) {
      pending++;
      continue;
    }
    const sorted = [...group].sort((a, b) => pct(b) - pct(a));
    const difference = Math.abs(pct(sorted[0]) - pct(sorted[1]));
    if (difference < 0.000001) {
      tied++;
    } else {
      resolved++;
      if (!highlight || difference > highlight.difference) {
        highlight = { group: sorted, difference };
      }
    }
  }
  $("dashStates").innerHTML = [
    ["Con líder provisional", resolved],
    ["Empates", tied],
    ["Pendientes / sin rival", pending],
  ]
    .map(
      ([label, value]) =>
        `<div class="dash-state"><span>${label}</span><strong>${value}</strong></div>`,
    )
    .join("");

  if (highlight) {
    const [first, second] = highlight.group;
    $("dashDuel").innerHTML = `<p class="tiny">${safe(first.canal)} · Llave ${safe(first.llave)}</p><div class="dash-duel-people"><div class="dash-duel-person"><span class="dash-duel-avatar" aria-hidden="true"></span><span class="dash-duel-person-details"><b>${safe(first.nombre)}</b><strong>${dashPct(pct(first))}</strong></span></div><em>VS</em><div class="dash-duel-person"><span class="dash-duel-avatar" aria-hidden="true"></span><span class="dash-duel-person-details"><b>${safe(second.nombre)}</b><strong>${dashPct(pct(second))}</strong></span></div></div><p class="tiny">Resultado provisional</p><button type="button" id="dashViewDuel">Ver duelo</button>`;
    $("dashViewDuel").addEventListener("click", () => openDuel(first.id));
  } else {
    $("dashDuel").textContent = "No hay duelos resueltos en esta selección.";
  }
}

["dashCanal", "dashRegion", "dashGrupo"].forEach((id) =>
  $(id).addEventListener("change", renderDashboard),
);
$("dashReset").addEventListener("click", () => {
  $("dashCanal").value = "";
  $("dashRegion").value = "";
  $("dashGrupo").value = "";
  renderDashboard();
});
renderDashboard();
dashboardReady = true;
renderDashboard();

const duelsQuick = document.getElementById("duelsQuick");

if (duelsQuick) {
  duelsQuick.addEventListener("click", () => {
    document.getElementById("categoriesTab").click();

    document.getElementById("detail").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });
}

function applySession(role,token,nombre){
 sessionRole=role;sessionToken=token;
 document.body.classList.remove('auth-locked');$('loginScreen').hidden=true;
 $('sessionBar').hidden=false;$('sessionRole').textContent=`${nombre} · ${role==='supervisor'?'Supervisor':'Vendedor'}`;
 for(const id of ['dashboardTab','rankingTab','participantsTab'])$(id).hidden=role!=='supervisor';
 $('legacySummary').hidden=role!=='supervisor';
 $('categoriesTab').click();
 if(role==='supervisor')$('dashboardTab').click();
 refreshCloud();
}
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();$('loginError').textContent='Validando acceso…';
 try{const usuario=$('loginUser').value.trim();const password=$('loginPassword').value;
 const res=await fetch(API_URL+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario,password})});
 const data=await res.json();if(!res.ok||!data.token)throw Error(data.error||'No autorizado');
 $('loginPassword').value='';$('loginError').textContent='';applySession(data.role,data.token,data.nombre);
 }catch(error){$('loginError').textContent=error.message}
});
$('logoutBtn').addEventListener('click',()=>{sessionToken=null;sessionRole=null;base=[];advances={};document.body.classList.add('auth-locked');$('loginScreen').hidden=false;$('sessionBar').hidden=true;if($('duelDialog').open)$('duelDialog').close();channels.splice(0);$('channel').innerHTML='';$('tabs').innerHTML='';localStorage.removeItem('f2f-participantes-2026');localStorage.removeItem('f2f-avances-2026');});
