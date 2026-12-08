const node = (tag, text, className) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (className) n.className = className;
  return n;
};
const list = document.querySelector("#catalog"),
  status = document.querySelector("#catalogStatus");
const money = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
});
let records = [];
async function get(url) {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(
      "Dati non disponibili. Verifica che il backend della clinica sia avviato.",
    );
  return response.json();
}
function link(text, url) {
  const a = node("a", text, "button");
  a.href = url;
  return a;
}
function card(item) {
  const article = node("article", null, "card");
  const page = document.body.dataset.page;
  if (page === "medici") {
    article.append(
      node(
        "div",
        item.fullName
          .replace(/Dott\.ssa|Dott\./gi, "")
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((x) => x[0])
          .join(""),
        "avatar",
      ),
      node("h2", item.fullName),
      node("p", `${item.specialty} · ${item.location}`),
      node("p", "Personaggio fittizio · biografia inventata"),
      link("Profilo e disponibilità", `medico.html?id=${item.id}`),
    );
  }
  if (page === "prestazioni") {
    article.append(
      node("h2", item.name),
      node("p", item.specialty),
      node("p", item.description || "Prestazione dimostrativa del progetto."),
      node(
        "p",
        `${item.durationMinutes} minuti · ${money.format(item.price)}`,
        "meta",
      ),
      node(
        "p",
        "Preparazione: le istruzioni dipendono dalla prestazione. In questa demo non sono fornite indicazioni cliniche personalizzate.",
      ),
      link(
        "Scegli il medico",
        `medici.html?search=${encodeURIComponent(item.specialty)}`,
      ),
    );
  }
  if (page === "sedi") {
    article.append(
      node("div", "⌂", "avatar"),
      node("h2", item.name),
      node(
        "p",
        [item.address, item.city].filter(Boolean).join(" · ") ||
          "Sede online dimostrativa",
      ),
      node(
        "p",
        "Consulta gli orari dei medici di questa sede nel calendario di prenotazione.",
      ),
      link(
        "Medici della sede",
        `medici.html?search=${encodeURIComponent(item.name)}`,
      ),
    );
  }
  return article;
}
function render() {
  const term = document
    .querySelector("#catalogSearch")
    .value.toLocaleLowerCase("it-IT");
  const matches = records.filter((x) =>
    [x.name, x.fullName, x.specialty, x.location, x.city]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("it-IT")
      .includes(term),
  );
  list.replaceChildren(...matches.map(card));
  status.textContent = matches.length
    ? `${matches.length} risultati`
    : "Nessun risultato per questa ricerca.";
}
async function profile() {
  document.querySelector("#catalogFilters").hidden = true;
  const id = Number(new URLSearchParams(location.search).get("id"));
  if (!Number.isInteger(id) || id < 1) throw new Error("Profilo non trovato.");
  const doctor = await get(`/api/doctors/${id}`);
  document.querySelector("h1").textContent = doctor.fullName;
  const main = node("article", null, "card");
  main.append(
    node(
      "div",
      doctor.fullName
        .replace(/Dott\.ssa|Dott\./gi, "")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((x) => x[0])
        .join(""),
      "avatar",
    ),
    node("h2", doctor.specialty),
    node("p", doctor.location),
    node("strong", "Biografia inventata · personaggio dimostrativo"),
    node(
      "p",
      `Nel progetto Clinica Aurora, ${doctor.fullName} è un personaggio fittizio dedicato a ${doctor.specialty.toLowerCase()}. ${doctor.biography || "Il profilo illustra il percorso di una visita specialistica, senza rappresentare una persona reale."}`,
    ),
  );
  const side = node("aside", null, "card");
  side.append(node("h2", "Disponibilità"), node("p", "Caricamento…"));
  const target = document.querySelector("#profile");
  target.replaceChildren(main, side);
  target.hidden = false;
  status.textContent = "";
  if (doctor.isAvailable) {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Rome",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const response = await fetch(`/api/doctors/${id}/next-slot?from=${today}`);
    side.replaceChildren(node("h2", "Disponibilità"));
    if (response.status === 204)
      side.append(node("p", "Nessuno slot libero nei prossimi 28 giorni."));
    else if (response.ok) {
      const slot = await response.json();
      side.append(
        node(
          "p",
          new Intl.DateTimeFormat("it-IT", {
            timeZone: "Europe/Rome",
            dateStyle: "full",
            timeStyle: "short",
          }).format(new Date(slot.startsAt)),
        ),
      );
    } else
      side.append(node("p", "Disponibilità temporaneamente non caricata."));
    side.append(link("Prenota con questo medico", `index.html?doctorId=${id}`));
  } else
    side.replaceChildren(
      node("h2", "Non prenotabile"),
      node("p", "Questo medico non è disponibile."),
    );
  const services = await get(
    `/api/medical-services?active=true&doctorId=${id}`,
  );
  for (const service of services) {
    const item = node("article", null, "card");
    item.append(
      node("h2", service.name),
      node("p", service.description),
      node(
        "p",
        `${service.durationMinutes} min · ${money.format(service.price)}`,
      ),
      link(
        "Prenota la prestazione",
        `index.html?doctorId=${id}&serviceId=${service.id}`,
      ),
    );
    list.append(item);
  }
}
document.querySelector("#catalogFilters").addEventListener("submit", (e) => {
  e.preventDefault();
  render();
});
(async () => {
  try {
    const page = document.body.dataset.page;
    if (page === "medico") {
      await profile();
      return;
    }
    records = await get(
      page === "medici"
        ? "/api/doctors"
        : page === "sedi"
          ? "/api/locations"
          : "/api/medical-services?active=true",
    );
    document.querySelector("#catalogSearch").value =
      new URLSearchParams(location.search).get("search") || "";
    render();
  } catch (error) {
    status.textContent = error.message;
    status.className = "error";
  }
})();
