using ClinicaAurora.Data;
using ClinicaAurora.Services;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace ClinicaAurora.Endpoints;

public sealed record SelfRescheduleRequest(DateTimeOffset AppointmentDate);
public static class ExperienceEndpoints
{
    public static IEndpointRouteBuilder MapExperience(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/admin/appointments/{id:int}/history", async (int id, KlinikDbContext db, CancellationToken ct) =>
            await db.AppointmentAudits.AsNoTracking().Where(x => x.AppointmentId == id).OrderByDescending(x => x.Id).Take(100).ToListAsync(ct));
        app.MapGet("/api/admin/appointments/{id:int}/management-link", async (int id, KlinikDbContext db, BookingWorkflow workflow, CancellationToken ct) =>
        {
            var item = await db.Appointments.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id, ct);
            return item is null ? Results.NotFound() : Results.Ok(new { managementUrl = workflow.Link(item) });
        });
        app.MapGet("/api/admin/notifications", async (KlinikDbContext db, BookingWorkflow workflow, CancellationToken ct) =>
        {
            await workflow.PrepareNotificationsAsync(ct);
            return Results.Ok(await db.BookingNotifications.AsNoTracking().OrderByDescending(x => x.Id).Take(100)
                .Select(x => new { x.Id, x.AppointmentId, x.Kind, x.Recipient, x.Preview, x.State, x.CreatedAt }).ToListAsync(ct));
        });
        app.MapGet("/api/admin/calendar", async (DateOnly from, int? doctorId, KlinikDbContext db, CancellationToken ct) =>
        {
            if (from.Year is < 2000 or > 2098 || doctorId is <= 0) return Results.BadRequest();
            var zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Rome");
            var start = TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue), zone);
            var end = TimeZoneInfo.ConvertTimeToUtc(from.AddDays(7).ToDateTime(TimeOnly.MinValue), zone);
            var query = db.Appointments.AsNoTracking().Where(x => x.AppointmentDate < end && x.AppointmentDate >= start);
            if (doctorId.HasValue) query = query.Where(x => x.DoctorId == doctorId);
            var total = await query.CountAsync(ct);
            var items = await query.OrderBy(x => x.AppointmentDate).ThenBy(x => x.Id).Take(1000)
                .Select(x => new { x.Id, x.PatientName, x.AppointmentDate, x.DurationMinutes, x.Status, x.DoctorId, Doctor = x.Doctor!.FullName, Location = x.Doctor.Location!.Name }).ToListAsync(ct);
            var schedules = await db.DoctorSchedules.AsNoTracking().Where(x => x.IsActive && (!doctorId.HasValue || x.DoctorId == doctorId))
                .Select(x => new { x.DoctorId, Doctor = x.Doctor!.FullName, x.DayOfWeek, x.StartTime, x.EndTime }).ToListAsync(ct);
            var absences = await db.DoctorAbsences.AsNoTracking().Where(x => x.StartsAt < end && x.EndsAt > start && (!doctorId.HasValue || x.DoctorId == doctorId))
                .Select(x => new { x.DoctorId, Doctor = x.Doctor!.FullName, x.StartsAt, x.EndsAt }).ToListAsync(ct);
            return Results.Ok(new { items, schedules, absences, total, truncated = total > 1000 });
        });
        app.MapGet("/api/self-service/appointment", async (HttpContext context, BookingWorkflow workflow, KlinikDbContext db, CancellationToken ct) =>
        {
            context.Response.Headers.CacheControl = "no-store";
            var item = await workflow.ResolveAsync(context.Request.Headers["X-Booking-Token"], ct);
            if (item is null) return Results.NotFound(new { message = "Collegamento non valido o scaduto." });
            var details = await db.Appointments.AsNoTracking().Where(x => x.Id == item.Id && x.ManagementStamp == item.ManagementStamp).Select(x => new
            {
                x.Id,
                x.PatientName,
                x.AppointmentDate,
                x.DurationMinutes,
                x.Status,
                x.DoctorId,
                x.MedicalServiceId,
                Doctor = x.Doctor!.FullName,
                Location = x.Doctor.Location!.Name,
                Address = x.Doctor.Location.Address,
                Service = x.MedicalService == null ? "Visita standard" : x.MedicalService.Name
            }).SingleOrDefaultAsync(ct);
            return details is null
                ? Results.NotFound(new { message = "Collegamento non valido o scaduto." })
                : Results.Ok(details);
        });
        app.MapPost("/api/self-service/cancel", (HttpContext c, BookingWorkflow w, CancellationToken ct) => Mutate(c, w, null, true, ct));
        app.MapPost("/api/self-service/reschedule", (SelfRescheduleRequest request, HttpContext c, BookingWorkflow w, CancellationToken ct) => Mutate(c, w, request.AppointmentDate.UtcDateTime, false, ct));
        return app;
    }
    private static async Task<IResult> Mutate(HttpContext context, BookingWorkflow workflow, DateTime? date, bool cancel, CancellationToken ct)
    {
        context.Response.Headers.CacheControl = "no-store";
        var item = await workflow.ResolveAsync(context.Request.Headers["X-Booking-Token"], ct);
        if (item is null) return Results.NotFound(new { message = "Collegamento non valido o scaduto." });
        try { await workflow.SelfServiceAsync(item.Id, item.ManagementStamp, date, cancel, ct); return Results.NoContent(); }
        catch (SqlException ex) when (ex.Number is >= 50000 and <= 59999) { return Results.Conflict(new { message = ex.Message }); }
    }
}
