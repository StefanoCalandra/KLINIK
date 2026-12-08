import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { authenticateContext } from './admin-auth.mjs';

const base = process.env.KLINIK_API_URL ?? 'http://127.0.0.1:5043';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE ?? '/usr/bin/chromium', headless: true });
const admin = await browser.newContext({ timezoneId: 'Europe/Rome' });
const patient = await browser.newContext({ timezoneId: 'America/New_York' });
await authenticateContext(admin, base);
const cleanup = [], checks = [], errors = [];
async function create(path, data, context = admin) {
  const response = await context.request.post(base + path, { data });
  assert.equal(response.status(), 201, await response.text());
  const result = await response.json();
  cleanup.push(`${path}/${result.id}`);
  return result;
}
const get = async path => (await admin.request.get(base + path)).json();
const isoDate = date => date.toISOString().slice(0, 10);
try {
  const name = `Experience ${Date.now()}`;
  const { id: specialtyId } = await create('/api/specialties', { name });
  const { id: locationId } = await create('/api/locations', { name, city: 'Demo', address: 'Indirizzo inventato' });
  const { id: doctorId } = await create('/api/doctors', { fullName: name, specialtyId, locationId, isAvailable: true, biography: 'Profilo inventato per un progetto dimostrativo.' });
  const { id: medicalServiceId } = await create('/api/medical-services', { name, specialtyId, price: 45, durationMinutes: 30, isActive: true });
  assert.equal((await admin.request.put(`${base}/api/medical-services/${medicalServiceId}/doctors/${doctorId}`)).status(), 204);
  cleanup.push(`/api/medical-services/${medicalServiceId}/doctors/${doctorId}`);
  for (let day = 0; day < 7; day++) await create('/api/doctor-schedules', { doctorId, dayOfWeek: day, startTime: '00:00:00', endTime: '23:30:00', slotDurationMinutes: 30, isActive: true });
  const date = isoDate(new Date(Date.now() + 7 * 86400000));
  const slots = await get(`/api/doctors/${doctorId}/slots?date=${date}&medicalServiceId=${medicalServiceId}`);
  const payload = { patientName: name, phone: '000000', email: 'demo@example.invalid', doctorId, medicalServiceId, appointmentDate: slots[10].startsAt };
  const booking = await create('/api/appointments', payload, patient);
  const token = new URLSearchParams(new URL(booking.managementUrl, base).hash.slice(1)).get('token');
  const tokenHeaders = { 'X-Booking-Token': token };
  const self = (path, data) => patient.request.post(`${base}/api/self-service/${path}`, { headers: tokenHeaders, data });
  assert.equal((await patient.request.get(`${base}/api/admin/calendar?from=${date}`)).status(), 401);
  assert.equal((await patient.request.get(`${base}/api/admin/notifications`)).status(), 401);
  assert.equal((await patient.request.get(`${base}/api/admin/appointments/${booking.id}/history`)).status(), 401);
  assert.equal((await patient.request.post(`${base}/api/self-service/cancel`)).status(), 404);
  assert.equal((await patient.request.get(`${base}/api/self-service/appointment`, { headers: { 'X-Booking-Token': token + 'corrupt' } })).status(), 404);
  const resolved = await patient.request.get(`${base}/api/self-service/appointment`, { headers: tokenHeaders });
  assert.equal(resolved.status(), 200);
  assert.equal(resolved.headers()['cache-control'], 'no-store');
  assert.equal((await resolved.json()).id, booking.id);
  const history = await get(`/api/admin/appointments/${booking.id}/history`);
  assert.equal(history[0].actor, 'Richiesta online');
  assert.equal(history[0].action, 'Creata');
  checks.push('Prenotazione pubblica, token e autorizzazioni');

  const page = await admin.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}/admin.html`);
  await page.locator('#adminMain').waitFor({ state: 'visible' });
  await page.locator('#search').fill(`AUR-${String(booking.id).padStart(6, '0')}`);
  await page.locator('#filters button[type=submit]').click();
  await page.waitForFunction(() => document.querySelector('#total').textContent === '1');
  await page.locator(`#visits tr[data-id="${booking.id}"]`).getByRole('button', { name: /Dettagli/ }).click();
  await page.locator('#bookingHistory').getByText(/Creata/).waitFor();
  await page.locator('#editBooking').click();
  await page.locator('#editSlot option').filter({ hasText: 'attuale' }).waitFor({ state: 'attached' });
  await page.locator('#editPhone').fill('111111');
  await page.locator('#editNotes').fill('Modifica da interfaccia');
  await page.locator('#saveEdit').click();
  await page.locator('#editDialog').waitFor({ state: 'hidden' });
  let saved = await get(`/api/appointments/${booking.id}`);
  assert.equal(saved.phone, '111111');
  assert.equal(saved.notes, 'Modifica da interfaccia');
  assert.equal(new Date(saved.appointmentDate).getTime(), new Date(payload.appointmentDate).getTime());
  assert.equal((await patient.request.get(`${base}/api/self-service/appointment`, { headers: tokenHeaders })).status(), 404, 'Cambio recapiti revoca link precedente');
  const newLink = await get(`/api/admin/appointments/${booking.id}/management-link`);
  const newToken = new URLSearchParams(new URL(newLink.managementUrl, base).hash.slice(1)).get('token');
  tokenHeaders['X-Booking-Token'] = newToken;
  assert.equal((await get(`/api/admin/appointments/${booking.id}/history`))[0].actor, process.env.KLINIK_ADMIN_USERNAME ?? 'admin');
  checks.push('Modifica completa admin e revoca vecchi link');

  const absenceDay = isoDate(new Date(new Date(date + 'T12:00:00Z').getTime() + 2 * 86400000));
  const absenceSlots = await get(`/api/doctors/${doctorId}/slots?date=${absenceDay}`);
  await create('/api/doctor-absences', { doctorId, reason: 'Assenza dimostrativa', startsAt: absenceSlots[2].startsAt, endsAt: absenceSlots[3].endsAt });
  await page.locator('#calendarFrom').fill(date);
  await page.locator('#calendarDoctor').selectOption(String(doctorId));
  await page.locator('#calendarForm button').click();
  await page.locator('.calendar-item').filter({ hasText: name }).waitFor();
  assert.equal(await page.locator('.calendar-day').count(), 7);
  assert.ok(await page.locator('.shift').count() >= 7);
  assert.equal(await page.locator('.absence').count(), 1);
  await page.locator('.calendar-item').filter({ hasText: name }).click();
  await page.locator('#details').waitFor({ state: 'visible' });
  await page.locator('#closeDetails').click();
  checks.push('Calendario settimanale con turni e dettagli');

  assert.equal((await admin.request.put(`${base}/api/appointments/${booking.id}/status`, { data: { status: 'Confermata' } })).status(), 204);
  const conflict = await create('/api/appointments', { ...payload, patientName: name + ' conflict', appointmentDate: slots[11].startsAt });
  assert.equal((await self('reschedule', { appointmentDate: slots[11].startsAt })).status(), 409);
  const manage = await patient.newPage();
  manage.on('pageerror', e => errors.push(e.message));
  await manage.goto(new URL(newLink.managementUrl, base).href);
  await manage.locator('#manageContent').waitFor({ state: 'visible' });
  await manage.locator('#manageSlot option').nth(2).waitFor({ state: 'attached' });
  await manage.locator('#manageSlot').selectOption(slots[12].startsAt);
  await manage.locator('#reschedule').click();
  await manage.waitForFunction(() => document.querySelector('#manageDetails').textContent.includes('In attesa'));
  saved = await get(`/api/appointments/${booking.id}`);
  assert.equal(saved.status, 'In attesa');
  assert.equal(new Date(saved.appointmentDate).getTime(), new Date(slots[12].startsAt).getTime());
  assert.equal((await get(`/api/admin/appointments/${booking.id}/history`))[0].actor, 'Paziente (collegamento)');
  manage.on('dialog', d => d.accept());
  await manage.locator('#cancelBooking').click();
  await manage.waitForFunction(() => document.querySelector('#manageDetails').textContent.includes('Annullata'));
  assert.equal((await self('reschedule', { appointmentDate: slots[13].startsAt })).status(), 409);
  assert.equal((await get(`/api/appointments/${booking.id}`)).status, 'Annullata');
  checks.push('Link paziente: conflitto, spostamento e annullamento reali');

  // Un appuntamento entro 24 ore confermato produce un solo promemoria simulato.
  const tomorrow = isoDate(new Date(Date.now() + 86400000));
  const soon = await get(`/api/doctors/${doctorId}/slots?date=${tomorrow}`);
  const within24 = soon.find(s => new Date(s.startsAt) > new Date() && new Date(s.startsAt).getTime() < Date.now() + 86400000);
  assert.ok(within24, 'Slot per verificare il promemoria entro 24 ore');
  const reminder = await create('/api/appointments', { ...payload, appointmentDate: within24.startsAt });
  assert.equal((await admin.request.put(`${base}/api/appointments/${reminder.id}/status`, { data: { status: 'Confermata' } })).status(), 204);
  await get('/api/admin/notifications');
  let notifications = await get('/api/admin/notifications');
  const reminders = notifications.filter(n => n.appointmentId === reminder.id && n.kind === 'Promemoria');
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].state, 'Simulata');
  assert.match(reminders[0].preview, /nessuna email inviata/);
  assert.ok(notifications.some(n => n.appointmentId === booking.id && n.kind === 'Annullamento'));
  await page.locator('#loadNotifications').click();
  await page.locator('#notificationList details').first().waitFor();
  assert.match(await page.locator('#notificationMessage').innerText(), /nessun invio/);
  checks.push('Conferme e promemoria idempotenti in sola simulazione');

  for (const route of ['medici.html', `medico.html?id=${doctorId}`, 'prestazioni.html', 'sedi.html']) {
    await manage.goto(`${base}/${route}`);
    await manage.locator('.card').first().waitFor();
    assert.equal(await manage.locator('img').count(), 0);
    assert.match(await manage.locator('.demo').innerText(), /inventat|fittiz/i);
    await manage.setViewportSize({ width: 360, height: 800 });
    assert.ok(await manage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await manage.goto(`${base}/index.html?doctorId=${doctorId}&serviceId=${medicalServiceId}`);
  await manage.waitForFunction(id => document.querySelector('#bookingService').value === String(id), medicalServiceId);
  assert.equal(await manage.locator('#bookingDoctor').inputValue(), String(doctorId));
  assert.deepEqual(errors, []);
  checks.push('Cataloghi senza foto, biografie finte e collegamento alla prenotazione');
  console.log(JSON.stringify({ checks }));
} finally {
  for (const path of cleanup.reverse()) {
    const response = await admin.request.delete(base + path);
    assert.ok([204, 404].includes(response.status()), `${path}: ${await response.text()}`);
  }
  await browser.close();
}
