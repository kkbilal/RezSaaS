using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RezSaaS.Modules.TenantManagement.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTenantStatusCreatedAtIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_Tenants_Status_CreatedAtUtc",
                schema: "tenant_management",
                table: "Tenants",
                columns: new[] { "Status", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Tenants_Status_CreatedAtUtc",
                schema: "tenant_management",
                table: "Tenants");
        }
    }
}
