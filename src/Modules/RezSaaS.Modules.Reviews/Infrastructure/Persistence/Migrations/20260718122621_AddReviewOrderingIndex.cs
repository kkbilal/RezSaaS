using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RezSaaS.Modules.Reviews.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddReviewOrderingIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Reviews_TenantId_BusinessId_Status",
                schema: "reviews",
                table: "Reviews");

            migrationBuilder.CreateIndex(
                name: "IX_Reviews_TenantId_BusinessId_Status_CreatedAtUtc",
                schema: "reviews",
                table: "Reviews",
                columns: new[] { "TenantId", "BusinessId", "Status", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Reviews_TenantId_BusinessId_Status_CreatedAtUtc",
                schema: "reviews",
                table: "Reviews");

            migrationBuilder.CreateIndex(
                name: "IX_Reviews_TenantId_BusinessId_Status",
                schema: "reviews",
                table: "Reviews",
                columns: new[] { "TenantId", "BusinessId", "Status" });
        }
    }
}
