using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RezSaaS.Modules.Organization.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddBusinessNormalizedDisplayName : Migration
    {
        // Backfill haritasi ReFoldBranchNormalizedLocation ve TrText.Map ile BIREBIR ayni:
        //   İ,I,ı -> i | Ş,ş -> s | Ğ,ğ -> g | Ç,ç -> c | Ö,ö -> o | Ü,ü -> u
        // ardindan lower(); btrim TrText'teki Trim ile parite saglar.
        private const string FromChars = "İIıŞşĞğÇçÖöÜü";
        private const string ToChars = "iiissggccoouu";

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "NormalizedDisplayName",
                schema: "organization",
                table: "Businesses",
                type: "character varying(200)",
                maxLength: 200,
                nullable: false,
                defaultValue: "");

            migrationBuilder.Sql(
                "UPDATE organization.\"Businesses\" SET " +
                $"\"NormalizedDisplayName\" = lower(translate(btrim(\"DisplayName\"), '{FromChars}', '{ToChars}'));");

            migrationBuilder.CreateIndex(
                name: "IX_Businesses_NormalizedDisplayName",
                schema: "organization",
                table: "Businesses",
                column: "NormalizedDisplayName")
                .Annotation("Npgsql:IndexOperators", new[] { "text_pattern_ops" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Businesses_NormalizedDisplayName",
                schema: "organization",
                table: "Businesses");

            migrationBuilder.DropColumn(
                name: "NormalizedDisplayName",
                schema: "organization",
                table: "Businesses");
        }
    }
}
