using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RezSaaS.Modules.Booking.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCustomerBookingIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_Appointments_CustomerUserAccountId_TenantId_StartUtc",
                schema: "booking",
                table: "Appointments",
                columns: new[] { "CustomerUserAccountId", "TenantId", "StartUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_AppointmentRequests_CustomerUserAccountId_TenantId_Requeste~",
                schema: "booking",
                table: "AppointmentRequests",
                columns: new[] { "CustomerUserAccountId", "TenantId", "RequestedStartUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Appointments_CustomerUserAccountId_TenantId_StartUtc",
                schema: "booking",
                table: "Appointments");

            migrationBuilder.DropIndex(
                name: "IX_AppointmentRequests_CustomerUserAccountId_TenantId_Requeste~",
                schema: "booking",
                table: "AppointmentRequests");
        }
    }
}
