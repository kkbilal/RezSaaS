using System.Text.RegularExpressions;

namespace RezSaaS.BuildingBlocks.Text;

/// <summary>
/// Public URL slug kurali (tenant/business ve branch slug'lari icin ortak teknik kural):
/// yalnizca kucuk harf (a-z), rakam ve tire; harf/rakam ile baslar ve biter; 1-64 karakter.
/// Bosluk, Turkce karakter, tirnak veya ters bolu iceren slug public URL'yi bozar.
/// </summary>
public static partial class SlugRule
{
    public const int MaxLength = 64;

    public static bool IsValid(string? value)
    {
        return value is not null && SlugPattern().IsMatch(value);
    }

    [GeneratedRegex("^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$", RegexOptions.CultureInvariant)]
    private static partial Regex SlugPattern();
}
