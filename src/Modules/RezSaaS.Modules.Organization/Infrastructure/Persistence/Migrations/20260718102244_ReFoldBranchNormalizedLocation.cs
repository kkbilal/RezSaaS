using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RezSaaS.Modules.Organization.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ReFoldBranchNormalizedLocation : Migration
    {
        // Sema DEGISMIYOR; bu bir VERI migration'i. Branch.NormalizedCity/District artik
        // TrText.Fold ile uretiliyor (eskiden ToUpperInvariant). Mevcut satirlari ayni
        // katlamaya getir ki sehir/ilce filtresi eski kayitlarda da eslessin.
        //
        // translate(...) haritasi TrText.Map ile BIREBIR ayni olmali:
        //   İ,I,ı -> i | Ş,ş -> s | Ğ,ğ -> g | Ç,ç -> c | Ö,ö -> o | Ü,ü -> u
        // ardindan lower() kalan A-Z'yi kucultur. (Lowercase 'i' from-set'te yok cunku
        // zaten 'i'; ToLowerInvariant ile ayni sonuc.)
        private const string FromChars = "İIıŞşĞğÇçÖöÜü";
        private const string ToChars = "iiissggccoouu";

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                "UPDATE organization.\"Branches\" SET " +
                $"\"NormalizedCity\" = lower(translate(\"City\", '{FromChars}', '{ToChars}')), " +
                $"\"NormalizedDistrict\" = lower(translate(\"District\", '{FromChars}', '{ToChars}'));");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Eski davranisin (ToUpperInvariant) en yakin karsiligi. Geri alma nadir;
            // best-effort. TR diyakritikler upper()'da tam donmese de kabul edilir.
            migrationBuilder.Sql(
                "UPDATE organization.\"Branches\" SET " +
                "\"NormalizedCity\" = upper(\"City\"), " +
                "\"NormalizedDistrict\" = upper(\"District\");");
        }
    }
}
