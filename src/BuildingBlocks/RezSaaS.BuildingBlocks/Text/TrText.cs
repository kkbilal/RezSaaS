using System.Text;

namespace RezSaaS.BuildingBlocks.Text;

/// <summary>
/// Turkce-duyarli metin katlama (folding). Arama/eslesme ANAHTARI uretir:
/// diyakritikleri ve buyuk/kucuk harf farkini kaldirir.
///
/// NEDEN: <c>ToUpperInvariant</c> Turkce i/İ ciftini bozar. Kullanici "istanbul"
/// (noktali kucuk i) yazip da kayit "İstanbul" ise, InvariantCulture ile:
///   "istanbul".ToUpperInvariant() = "ISTANBUL" (noktasiz I)
///   "İstanbul".ToUpperInvariant() = "İSTANBUL" (noktali İ)
/// -> ESLESMEZ. Fold ikisini de "istanbul"a indirger.
///
/// KURAL (kayit yazimi ile sorgu AYNI foldu kullanmali; ayrica bu C# mantigi ile
/// EF migration'daki SQL <c>lower(translate(...))</c> BIREBIR ayni sonucu vermeli):
///   İ,I,ı,i -> i | Ş,ş -> s | Ğ,ğ -> g | Ç,ç -> c | Ö,ö -> o | Ü,ü -> u
///   ardindan kalanlar ToLowerInvariant, bas/son bosluk kirpilir.
/// </summary>
public static class TrText
{
    // Migration SQL'i ile PARITE: translate('İIıŞşĞğÇçÖöÜü', 'iiissggccoouu').
    private static char Map(char c) => c switch
    {
        'İ' or 'I' or 'ı' or 'i' => 'i',
        'Ş' or 'ş' => 's',
        'Ğ' or 'ğ' => 'g',
        'Ç' or 'ç' => 'c',
        'Ö' or 'ö' => 'o',
        'Ü' or 'ü' => 'u',
        _ => c
    };

    /// <summary>
    /// Metni eslesme anahtarina katlar. null/bosluk icin bos string doner.
    /// </summary>
    public static string Fold(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return string.Empty;
        }

        string trimmed = value.Trim();
        var builder = new StringBuilder(trimmed.Length);
        foreach (char c in trimmed)
        {
            builder.Append(Map(c));
        }

        // Kalan (haritalanmamis) karakterler icin invariant kucuk harf.
        return builder.ToString().ToLowerInvariant();
    }
}
