IF COL_LENGTH(N'dbo.Appointments',N'ManagementStamp') IS NULL
    ALTER TABLE dbo.Appointments ADD ManagementStamp uniqueidentifier NOT NULL CONSTRAINT DF_Appointments_ManagementStamp DEFAULT NEWID();
GO
IF OBJECT_ID(N'dbo.AppointmentAudits',N'U') IS NULL
    CREATE TABLE dbo.AppointmentAudits (
        Id int IDENTITY PRIMARY KEY, AppointmentId int NOT NULL,
        Action nvarchar(40) NOT NULL, Actor nvarchar(80) NOT NULL,
        BeforeJson nvarchar(max) NULL, AfterJson nvarchar(max) NULL,
        CreatedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
IF OBJECT_ID(N'dbo.BookingNotifications',N'U') IS NULL
    CREATE TABLE dbo.BookingNotifications (
        Id int IDENTITY PRIMARY KEY, AppointmentId int NOT NULL,
        Kind nvarchar(40) NOT NULL, Recipient nvarchar(150) NOT NULL,
        Payload nvarchar(max) NOT NULL, Preview nvarchar(max) NULL,
        State nvarchar(30) NOT NULL DEFAULT N'Da preparare',
        AppointmentDate datetime2 NOT NULL, CreatedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.AppointmentAudits') AND name=N'IX_AppointmentAudits_AppointmentId_CreatedAt')
    CREATE INDEX IX_AppointmentAudits_AppointmentId_CreatedAt ON dbo.AppointmentAudits(AppointmentId,CreatedAt DESC);
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.BookingNotifications') AND name=N'IX_BookingNotifications_State_Id')
    CREATE INDEX IX_BookingNotifications_State_Id ON dbo.BookingNotifications(State,Id);
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.BookingNotifications') AND name=N'UX_BookingNotifications_Reminder')
    CREATE UNIQUE INDEX UX_BookingNotifications_Reminder ON dbo.BookingNotifications(AppointmentId,AppointmentDate,Kind) WHERE Kind=N'Promemoria';
GO
CREATE OR ALTER TRIGGER dbo.tr_Appointments_Audit ON dbo.Appointments AFTER INSERT,UPDATE,DELETE AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS(SELECT 1 FROM inserted) AND NOT EXISTS(SELECT 1 FROM deleted) RETURN;
    DECLARE @Actor nvarchar(80)=COALESCE(CONVERT(nvarchar(80),SESSION_CONTEXT(N'KlinikActor')),N'SQL / manutenzione');
    -- Una modifica ai recapiti invalida i vecchi collegamenti personali.
    IF UPDATE(PatientName) OR UPDATE(Phone) OR UPDATE(Email)
    UPDATE a SET ManagementStamp=NEWID() FROM dbo.Appointments a
    JOIN inserted i ON i.Id=a.Id JOIN deleted d ON d.Id=i.Id
    WHERE EXISTS(SELECT i.PatientName,i.Phone,i.Email EXCEPT SELECT d.PatientName,d.Phone,d.Email);
    INSERT dbo.AppointmentAudits(AppointmentId,Action,Actor,BeforeJson,AfterJson)
    SELECT COALESCE(i.Id,d.Id),CASE WHEN d.Id IS NULL THEN N'Creata' WHEN i.Id IS NULL THEN N'Eliminata'
        WHEN i.Status=N'Annullata' AND d.Status<>i.Status THEN N'Annullata'
        WHEN i.Status<>d.Status THEN N'Stato modificato' ELSE N'Modificata' END,@Actor,
        CASE WHEN d.Id IS NULL THEN NULL ELSE (SELECT d.PatientName,d.Phone,d.Email,d.AppointmentDate,d.DurationMinutes,d.DoctorId,d.MedicalServiceId,d.Status,d.Notes FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES) END,
        CASE WHEN i.Id IS NULL THEN NULL ELSE (SELECT i.PatientName,i.Phone,i.Email,i.AppointmentDate,i.DurationMinutes,i.DoctorId,i.MedicalServiceId,i.Status,i.Notes FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES) END
    FROM inserted i FULL JOIN deleted d ON d.Id=i.Id
    WHERE i.Id IS NULL OR d.Id IS NULL OR EXISTS(
        SELECT i.PatientName,i.Phone,i.Email,i.AppointmentDate,i.DurationMinutes,i.DoctorId,i.MedicalServiceId,i.Status,i.Notes
        EXCEPT SELECT d.PatientName,d.Phone,d.Email,d.AppointmentDate,d.DurationMinutes,d.DoctorId,d.MedicalServiceId,d.Status,d.Notes);

    INSERT dbo.BookingNotifications(AppointmentId,Kind,Recipient,Payload,AppointmentDate)
    SELECT COALESCE(i.Id,d.Id),CASE WHEN d.Id IS NULL THEN N'Richiesta registrata' WHEN i.Id IS NULL THEN N'Eliminazione'
        WHEN i.Status=N'Annullata' THEN N'Annullamento' WHEN i.Status=N'Confermata' THEN N'Conferma' ELSE N'Aggiornamento' END,
        COALESCE(i.Email,d.Email),
        (SELECT COALESCE(i.PatientName,d.PatientName) AS PatientName,COALESCE(i.AppointmentDate,d.AppointmentDate) AS AppointmentDate,
            COALESCE(i.Status,N'Eliminata') AS Status,COALESCE(i.DoctorId,d.DoctorId) AS DoctorId FOR JSON PATH,WITHOUT_ARRAY_WRAPPER),
        COALESCE(i.AppointmentDate,d.AppointmentDate)
    FROM inserted i FULL JOIN deleted d ON d.Id=i.Id
    WHERE NULLIF(COALESCE(i.Email,d.Email),N'') IS NOT NULL AND (i.Id IS NULL OR d.Id IS NULL OR EXISTS(
        SELECT i.PatientName,i.Phone,i.Email,i.AppointmentDate,i.DurationMinutes,i.DoctorId,i.MedicalServiceId,i.Status,i.Notes
        EXCEPT SELECT d.PatientName,d.Phone,d.Email,d.AppointmentDate,d.DurationMinutes,d.DoctorId,d.MedicalServiceId,d.Status,d.Notes));
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_Appointment_SelfService
    @AppointmentId int,@ManagementStamp uniqueidentifier,@NewDate datetime2=NULL,@Cancel bit=0
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @Doctor int,@CurrentDoctor int,@Patient nvarchar(120),@Phone nvarchar(30),@Email nvarchar(150),@Notes nvarchar(1000),@Service int,@Status nvarchar(30),@Date datetime2,@Stamp uniqueidentifier;
    SELECT @Doctor=DoctorId FROM dbo.Appointments WHERE Id=@AppointmentId;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @Locked int;
        SELECT @Locked=Id FROM dbo.Doctors WITH(UPDLOCK,HOLDLOCK) WHERE Id=@Doctor;
        SELECT @CurrentDoctor=DoctorId,@Stamp=ManagementStamp,@Patient=PatientName,@Phone=Phone,@Email=Email,@Notes=Notes,@Service=MedicalServiceId,@Status=Status,@Date=AppointmentDate
            FROM dbo.Appointments WITH(UPDLOCK,HOLDLOCK) WHERE Id=@AppointmentId;
        IF @Stamp IS NULL OR @Stamp<>@ManagementStamp THROW 50005,'Collegamento non valido. Richiedere un nuovo collegamento alla segreteria.',1;
        IF @CurrentDoctor IS NULL THROW 50022,'Appuntamento inesistente.',1;
        IF @CurrentDoctor<>@Doctor THROW 50005,'Appuntamento modificato. Ricaricare la pagina.',1;
        IF @Date<=SYSUTCDATETIME() OR @Status NOT IN(N'In attesa',N'Confermata') THROW 50005,'Questa visita non è più modificabile dal collegamento.',1;
        IF @Cancel=1 UPDATE dbo.Appointments SET Status=N'Annullata' WHERE Id=@AppointmentId;
        ELSE EXEC dbo.usp_Appointment_Save @Patient,@Phone,@Email,@NewDate,@Doctor,@Notes,@Service,@AppointmentId,N'In attesa';
        COMMIT;
    END TRY BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO
