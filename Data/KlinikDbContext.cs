using ClinicaAurora.Models;
using Microsoft.EntityFrameworkCore;

namespace ClinicaAurora.Data;

public sealed class KlinikDbContext(DbContextOptions<KlinikDbContext> options) : DbContext(options)
{
    public DbSet<Specialty> Specialties => Set<Specialty>();
    public DbSet<Location> Locations => Set<Location>();
    public DbSet<Doctor> Doctors => Set<Doctor>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<PharmacyProduct> PharmacyProducts => Set<PharmacyProduct>();
    public DbSet<MedicalService> MedicalServices => Set<MedicalService>();
    public DbSet<DoctorService> DoctorServices => Set<DoctorService>();
    public DbSet<DoctorSchedule> DoctorSchedules => Set<DoctorSchedule>();

    public DbSet<DoctorAbsence> DoctorAbsences => Set<DoctorAbsence>();

    public DbSet<AdminAccount> AdminAccounts => Set<AdminAccount>();

    public DbSet<AppointmentAudit> AppointmentAudits => Set<AppointmentAudit>();
    public DbSet<BookingNotification> BookingNotifications => Set<BookingNotification>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Appointment>().ToTable(tb => tb.UseSqlOutputClause(false));
        modelBuilder.Entity<Appointment>().Property(x => x.ManagementStamp).HasDefaultValueSql("NEWID()");
        modelBuilder.Entity<AppointmentAudit>().Property(x => x.Action).HasMaxLength(40);
        modelBuilder.Entity<AppointmentAudit>().Property(x => x.Actor).HasMaxLength(80);
        modelBuilder.Entity<BookingNotification>().Property(x => x.Kind).HasMaxLength(40);
        modelBuilder.Entity<BookingNotification>().Property(x => x.Recipient).HasMaxLength(150);
        modelBuilder.Entity<BookingNotification>().Property(x => x.State).HasMaxLength(30).HasDefaultValue("Da preparare");
        modelBuilder.Entity<AppointmentAudit>().Property(x => x.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()").HasConversion(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        modelBuilder.Entity<BookingNotification>().Property(x => x.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()").HasConversion(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        modelBuilder.Entity<BookingNotification>().Property(x => x.AppointmentDate).HasConversion(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
        modelBuilder.Entity<BookingNotification>().HasIndex(x => new { x.State, x.Id });
        modelBuilder.Entity<AppointmentAudit>().HasIndex(x => new { x.AppointmentId, x.CreatedAt }).IsDescending(false, true);
        modelBuilder.Entity<BookingNotification>().HasIndex(x => new { x.AppointmentId, x.AppointmentDate, x.Kind }).IsUnique().HasDatabaseName("UX_BookingNotifications_Reminder").HasFilter("[Kind] = N'Promemoria'");
        modelBuilder.Entity<AdminAccount>().Property(x => x.Id).ValueGeneratedNever();
        modelBuilder.Entity<Appointment>().Property(x => x.DurationMinutes).HasDefaultValue(30);
        modelBuilder.Entity<Appointment>().HasOne(x => x.MedicalService).WithMany()
            .HasForeignKey(x => x.MedicalServiceId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<DoctorAbsence>().HasOne(x => x.Doctor).WithMany()
            .HasForeignKey(x => x.DoctorId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<DoctorAbsence>().HasIndex(x => new { x.DoctorId, x.StartsAt });
        modelBuilder.Entity<DoctorAbsence>().Property(x => x.StartsAt)
            .HasConversion(value => value, value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
        modelBuilder.Entity<DoctorAbsence>().Property(x => x.EndsAt)
            .HasConversion(value => value, value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
        modelBuilder.Entity<Specialty>().HasIndex(item => item.Name).IsUnique();
        modelBuilder.Entity<Location>().HasIndex(item => item.Name).IsUnique();
        modelBuilder.Entity<Doctor>()
            .HasOne(item => item.Specialty)
            .WithMany(item => item.Doctors)
            .HasForeignKey(item => item.SpecialtyId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<Doctor>()
            .HasOne(item => item.Location)
            .WithMany(item => item.Doctors)
            .HasForeignKey(item => item.LocationId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<Appointment>()
            .HasOne(item => item.Doctor)
            .WithMany(item => item.Appointments)
            .HasForeignKey(item => item.DoctorId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<Appointment>()
            .HasIndex(item => new { item.DoctorId, item.AppointmentDate })
            .IsUnique().HasFilter("[Status] <> N'Annullata'")
            .IncludeProperties(item => item.DurationMinutes);
        modelBuilder.Entity<Appointment>().HasIndex(item => new { item.CreatedAt, item.Id })
            .IsDescending(true, true).IncludeProperties(item => new { item.AppointmentDate, item.Status, item.DoctorId });
        modelBuilder.Entity<Appointment>().Property(item => item.AppointmentDate)
            .HasConversion(value => value, value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
        modelBuilder.Entity<Appointment>().Property(item => item.CreatedAt)
            .HasConversion(value => value, value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
        modelBuilder.Entity<MedicalService>().HasIndex(item => new { item.Name, item.SpecialtyId }).IsUnique();
        modelBuilder.Entity<MedicalService>()
            .HasOne(item => item.Specialty)
            .WithMany(item => item.MedicalServices)
            .HasForeignKey(item => item.SpecialtyId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<DoctorService>().HasKey(item => new { item.DoctorId, item.MedicalServiceId });
        modelBuilder.Entity<DoctorService>()
            .HasOne(item => item.Doctor)
            .WithMany(item => item.DoctorServices)
            .HasForeignKey(item => item.DoctorId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<DoctorService>()
            .HasOne(item => item.MedicalService)
            .WithMany(item => item.DoctorServices)
            .HasForeignKey(item => item.MedicalServiceId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<DoctorSchedule>()
            .HasOne(item => item.Doctor)
            .WithMany(item => item.Schedules)
            .HasForeignKey(item => item.DoctorId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<DoctorSchedule>()
            .HasIndex(item => new { item.DoctorId, item.DayOfWeek, item.StartTime })
            .IsUnique();
    }
}
