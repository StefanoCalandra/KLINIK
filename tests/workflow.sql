-- Eseguire esclusivamente su un database di sviluppo dopo workflow-schema.sql.
-- Tutti i record sintetici e le modifiche sono annullati dalla transazione.
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;
SET NOCOUNT ON;
BEGIN TRANSACTION;
BEGIN TRY
    DECLARE @Doctor int=(SELECT TOP(1) Id FROM dbo.Doctors WHERE IsAvailable=1 ORDER BY Id),@Date datetime2;
    SELECT TOP(1) @Date=s.StartsAt FROM (VALUES(1),(2),(3),(4),(5),(6),(7)) days(n)
    CROSS APPLY dbo.ufn_DoctorSlots(@Doctor,CONVERT(date,DATEADD(day,days.n,SYSUTCDATETIME())),NULL,NULL,NULL) s ORDER BY s.StartsAt;
    IF @Date IS NULL THROW 51000,'Serve un medico con disponibilità entro sette giorni.',1;
    DECLARE @Created TABLE(Id int,Status nvarchar(30));
    INSERT @Created EXEC dbo.usp_Appointment_Create @PatientName=N'Workflow SQL sintetico',@Phone=N'000',@Email=N'demo@example.invalid',@DoctorId=@Doctor,@AppointmentDate=@Date;
    DECLARE @Id int=(SELECT Id FROM @Created),@Before uniqueidentifier,@After uniqueidentifier;
    SELECT @Before=ManagementStamp FROM dbo.Appointments WHERE Id=@Id;
    IF NOT EXISTS(SELECT 1 FROM dbo.AppointmentAudits WHERE AppointmentId=@Id AND Action=N'Creata' AND Actor=N'SQL / manutenzione')
        THROW 51000,'Creazione SQL non registrata nello storico.',1;
    UPDATE dbo.Appointments SET Phone=N'111' WHERE Id=@Id;
    SELECT @After=ManagementStamp FROM dbo.Appointments WHERE Id=@Id;
    IF @Before=@After THROW 51000,'Modifica recapiti non revoca token precedente.',1;
    IF (SELECT COUNT(*) FROM dbo.AppointmentAudits WHERE AppointmentId=@Id)<>2 THROW 51000,'Storico duplicato o mancante.',1;
    UPDATE dbo.Appointments SET Phone=Phone WHERE Id=@Id;
    IF (SELECT COUNT(*) FROM dbo.AppointmentAudits WHERE AppointmentId=@Id)<>2 THROW 51000,'Aggiornamento invariato registrato.',1;
    IF NOT EXISTS(SELECT 1 FROM dbo.Appointments WHERE Id=@Id AND ManagementStamp=@After) THROW 51000,'Aggiornamento invariato revoca token.',1;
    EXEC dbo.usp_Appointment_SelfService @AppointmentId=@Id,@ManagementStamp=@After,@Cancel=1;
    IF NOT EXISTS(SELECT 1 FROM dbo.Appointments WHERE Id=@Id AND Status=N'Annullata') THROW 51000,'Annullamento personale non salvato.',1;
    DELETE dbo.Appointments WHERE Id=@Id;
    IF NOT EXISTS(SELECT 1 FROM dbo.AppointmentAudits WHERE AppointmentId=@Id AND Action=N'Eliminata') THROW 51000,'Storico perso dopo eliminazione.',1;
    IF NOT EXISTS(SELECT 1 FROM dbo.BookingNotifications WHERE AppointmentId=@Id AND Kind=N'Eliminazione' AND State=N'Da preparare') THROW 51000,'Simulazione eliminazione non accodata.',1;
    ROLLBACK;
    PRINT N'Workflow SQL OK: storico diretto, token revocati, aggiornamenti invariati, annullamento ed eliminazione.';
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK;
    THROW;
END CATCH;
