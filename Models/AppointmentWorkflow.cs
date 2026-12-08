namespace ClinicaAurora.Models;

public sealed class AppointmentAudit
{
    public int Id { get; set; }
    public int AppointmentId { get; set; }
    public string Action { get; set; } = "";
    public string Actor { get; set; } = "";
    public string? BeforeJson { get; set; }
    public string? AfterJson { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public sealed class BookingNotification
{
    public int Id { get; set; }
    public int AppointmentId { get; set; }
    public string Kind { get; set; } = "";
    public string Recipient { get; set; } = "";
    public string Payload { get; set; } = "";
    public string? Preview { get; set; }
    public string State { get; set; } = "Da preparare";
    public DateTime AppointmentDate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
