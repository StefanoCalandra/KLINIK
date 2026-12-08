using System.Data;
using System.Text.Json;
using ClinicaAurora.Data;
using ClinicaAurora.Models;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;

namespace ClinicaAurora.Services;

public sealed class BookingWorkflow(KlinikDbContext db, IDataProtectionProvider protection)
{
    private ITimeLimitedDataProtector Protector => protection.CreateProtector("Klinik.BookingManagement.v1").ToTimeLimitedDataProtector();
    public string Link(Appointment item) => "gestisci.html#token=" + Uri.EscapeDataString(Protector.Protect($"{item.Id}:{item.ManagementStamp}", TimeSpan.FromDays(30)));
    public async Task<Appointment?> ResolveAsync(string? token, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(token) || token.Length > 4096) return null;
        try
        {
            var parts = Protector.Unprotect(token).Split(':');
            if (parts.Length != 2 || !int.TryParse(parts[0], out var id) || !Guid.TryParse(parts[1], out var stamp)) return null;
            return await db.Appointments.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id && x.ManagementStamp == stamp, ct);
        }
        catch (System.Security.Cryptography.CryptographicException) { return null; }
        catch (FormatException) { return null; }
    }
    public async Task PrepareNotificationsAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        // Inserimento atomico/idempotente dei promemoria, solo per visite confermate.
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT dbo.BookingNotifications(AppointmentId,Kind,Recipient,Payload,AppointmentDate)
            SELECT a.Id,N'Promemoria',a.Email,
              (SELECT a.PatientName,a.AppointmentDate,a.Status,a.DoctorId FOR JSON PATH,WITHOUT_ARRAY_WRAPPER),a.AppointmentDate
            FROM dbo.Appointments a WHERE a.Status=N'Confermata' AND a.Email IS NOT NULL AND a.Email<>N''
              AND a.AppointmentDate>{now} AND a.AppointmentDate<=DATEADD(hour,24,{now})
              AND NOT EXISTS(SELECT 1 FROM dbo.BookingNotifications n WITH(UPDLOCK,HOLDLOCK)
                WHERE n.AppointmentId=a.Id AND n.AppointmentDate=a.AppointmentDate AND n.Kind=N'Promemoria');
            """, ct);
        var pending = await db.BookingNotifications.Where(x => x.State == "Da preparare").OrderBy(x => x.Id).Take(100).ToListAsync(ct);
        foreach (var item in pending)
        {
            using var json = JsonDocument.Parse(item.Payload);
            var date = json.RootElement.GetProperty("AppointmentDate").GetDateTime();
            var clinic = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(date, DateTimeKind.Utc), TimeZoneInfo.FindSystemTimeZoneById("Europe/Rome"));
            var appointment = await db.Appointments.AsNoTracking().SingleOrDefaultAsync(x => x.Id == item.AppointmentId, ct);
            item.Preview = $"SIMULAZIONE — nessuna email inviata\n{item.Kind}\nCodice AUR-{item.AppointmentId:000000}\nVisita: {clinic:dd/MM/yyyy HH:mm} (Roma)\nStato: {json.RootElement.GetProperty("Status").GetString()}";
            if (appointment is not null && item.Kind != "Eliminazione") item.Preview += "\nGestisci la richiesta (link valido 30 giorni): " + Link(appointment);
            item.State = "Simulata";
        }
        await db.SaveChangesAsync(ct);
    }
    public async Task SelfServiceAsync(int id, Guid stamp, DateTime? date, bool cancel, CancellationToken ct)
    {
        await db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var cmd = db.Database.GetDbConnection().CreateCommand();
            cmd.CommandText = "dbo.usp_Appointment_SelfService"; cmd.CommandType = CommandType.StoredProcedure;
            var p = cmd.CreateParameter(); p.ParameterName = "@AppointmentId"; p.Value = id; cmd.Parameters.Add(p);
            p = cmd.CreateParameter(); p.ParameterName = "@ManagementStamp"; p.DbType = DbType.Guid; p.Value = stamp; cmd.Parameters.Add(p);
            p = cmd.CreateParameter(); p.ParameterName = "@NewDate"; p.DbType = DbType.DateTime2; p.Value = date is null ? DBNull.Value : date.Value; cmd.Parameters.Add(p);
            p = cmd.CreateParameter(); p.ParameterName = "@Cancel"; p.DbType = DbType.Boolean; p.Value = cancel; cmd.Parameters.Add(p);
            await cmd.ExecuteNonQueryAsync(ct);
        }
        finally { await db.Database.CloseConnectionAsync(); }
    }
}

public sealed class NotificationPreviewWorker(IServiceScopeFactory scopes, ILogger<NotificationPreviewWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<BookingWorkflow>().PrepareNotificationsAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex) { logger.LogWarning("Anteprime notifiche non preparate ({ErrorType}); nuovo tentativo tra un minuto.", ex.GetType().Name); }
            try { await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }
}

public static class AppointmentAuditScope
{
    public static async Task InvokeAsync(HttpContext context, RequestDelegate next)
    {
        var path = context.Request.Path;
        if (HttpMethods.IsGet(context.Request.Method) || HttpMethods.IsHead(context.Request.Method)
            || !(path.StartsWithSegments("/api/appointments") || path.StartsWithSegments("/api/self-service")))
        { await next(context); return; }
        var db = context.RequestServices.GetRequiredService<KlinikDbContext>();
        var actor = context.User.Identity?.IsAuthenticated == true ? context.User.Identity.Name!
            : path.StartsWithSegments("/api/self-service") ? "Paziente (collegamento)" : "Richiesta online";
        await db.Database.OpenConnectionAsync(context.RequestAborted);
        try
        {
            await db.Database.ExecuteSqlInterpolatedAsync($"EXEC sys.sp_set_session_context @key=N'KlinikActor',@value={actor}");
            await next(context);
        }
        finally
        {
            try { await db.Database.ExecuteSqlRawAsync("EXEC sys.sp_set_session_context @key=N'KlinikActor',@value=NULL"); }
            finally { await db.Database.CloseConnectionAsync(); }
        }
    }
}
