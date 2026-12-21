using FraudDetectionService.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FraudDetectionService.Infrastructure.Persistence.Configurations;

public sealed class WatchlistConfiguration : IEntityTypeConfiguration<WatchlistEntry>
{
    public void Configure(EntityTypeBuilder<WatchlistEntry> b)
    {
        b.ToTable("Watchlist", t =>
        {
            t.HasCheckConstraint("CK_Watchlist_Kind", "Kind IN ('Card','Device','CardDevice')");
            t.HasCheckConstraint("CK_Watchlist_List", "ListType IN ('Block','Trust')");
        });
        b.HasKey(w => w.Id);
        b.Property(w => w.Kind).HasMaxLength(16);
        b.Property(w => w.ListType).HasMaxLength(16);
        b.Property(w => w.ValueHash).HasMaxLength(160);
        b.Property(w => w.Reason).HasMaxLength(500);
        b.Property(w => w.RevokeReason).HasMaxLength(500);
        b.HasIndex(w => new { w.Kind, w.ValueHash, w.RevokedAt });
        b.HasIndex(w => w.SourceAlertId);
        b.HasOne<Alert>().WithMany().HasForeignKey(w => w.SourceAlertId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<AppUser>().WithMany().HasForeignKey(w => w.CreatedByUserId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<AppUser>().WithMany().HasForeignKey(w => w.RevokedByUserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class FraudReportConfiguration : IEntityTypeConfiguration<FraudReport>
{
    public void Configure(EntityTypeBuilder<FraudReport> b)
    {
        b.HasKey(r => r.Id);
        b.HasIndex(r => r.TransactionId).IsUnique();
        b.HasIndex(r => r.AlertId);
        b.Property(r => r.Source).HasMaxLength(32);
        b.Property(r => r.Reference).HasMaxLength(100);
        b.Property(r => r.Notes).HasMaxLength(1000);
        b.Property(r => r.DecisionAtReport).HasMaxLength(16);
        b.HasOne<Transaction>().WithMany().HasForeignKey(r => r.TransactionId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Alert>().WithMany().HasForeignKey(r => r.AlertId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<AppUser>().WithMany().HasForeignKey(r => r.CreatedByUserId).OnDelete(DeleteBehavior.Restrict);
    }
}
