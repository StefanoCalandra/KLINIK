const token = new URLSearchParams(location.hash.slice(1)).get("token");
const $ = (id) => document.getElementById(id);
let appointment,
  version = 0,
  busy = false;
const format = new Intl.DateTimeFormat("it-IT", {
  timeZone: "Europe/Rome",
  dateStyle: "full",
  timeStyle: "short",
});
async function api(url, options = {}) {
  const response = await fetch(url, {
    cache: "no-store",
    ...options,
    headers: {
      "X-Booking-Token": token || "",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (response.ok) return response.status === 204 ? null : response.json();
  const data = await response.json().catch(() => ({}));
  throw new Error(
    data.message || "Operazione non riuscita. Ricarica la pagina.",
  );
}
async function load() {
  try {
    appointment = await api("/api/self-service/appointment");
    $("manageContent").hidden = false;
    $("manageCode").textContent =
      `AUR-${String(appointment.id).padStart(6, "0")}`;
    $("manageDetails").textContent =
      `${appointment.patientName}\n${format.format(new Date(appointment.appointmentDate))}\n${appointment.doctor} · ${appointment.service}\n${appointment.location} · ${appointment.address || ""}\nStato: ${appointment.status}`;
    const editable =
      ["In attesa", "Confermata"].includes(appointment.status) &&
      new Date(appointment.appointmentDate) > new Date();
    $("manageForm").hidden = !editable;
    $("manageStatus").textContent = editable
      ? "Puoi spostare o annullare la richiesta. Uno spostamento torna in attesa di conferma."
      : "Questa richiesta non è più modificabile dal collegamento.";
    const dateFormat = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Rome",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    $("manageDate").min = dateFormat.format(new Date());
    $("manageDate").value = dateFormat.format(
      new Date(appointment.appointmentDate),
    );
    if (editable) await slots();
  } catch (error) {
    $("manageStatus").textContent = error.message;
    $("manageStatus").className = "error";
    $("manageContent").hidden = true;
  }
}
async function slots() {
  const current = ++version;
  $("manageSlot").replaceChildren(new Option("Caricamento…", ""));
  try {
    const query = new URLSearchParams({ date: $("manageDate").value });
    if (appointment.medicalServiceId)
      query.set("medicalServiceId", appointment.medicalServiceId);
    const data = await api(
      `/api/doctors/${appointment.doctorId}/slots?${query}`,
    );
    if (current !== version) return;
    $("manageSlot").replaceChildren(
      new Option(
        data.length ? "Scegli un orario" : "Nessun orario disponibile",
        "",
      ),
      ...data.map(
        (x) => new Option(format.format(new Date(x.startsAt)), x.startsAt),
      ),
    );
  } catch (error) {
    $("manageStatus").textContent = error.message;
  }
}
$("manageDate").addEventListener("change", slots);
async function mutate(cancel) {
  if (busy) return;
  if (cancel && !confirm("Annullare questa richiesta?")) return;
  busy = true;
  $("reschedule").disabled = true;
  $("cancelBooking").disabled = true;
  try {
    await api(`/api/self-service/${cancel ? "cancel" : "reschedule"}`, {
      method: "POST",
      ...(cancel
        ? {}
        : { body: JSON.stringify({ appointmentDate: $("manageSlot").value }) }),
    });
    await load();
  } catch (error) {
    $("manageStatus").textContent = error.message;
    await slots();
  } finally {
    busy = false;
    $("reschedule").disabled = false;
    $("cancelBooking").disabled = false;
  }
}
$("manageForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if ($("manageForm").reportValidity()) mutate(false);
});
$("cancelBooking").addEventListener("click", () => mutate(true));
load();
