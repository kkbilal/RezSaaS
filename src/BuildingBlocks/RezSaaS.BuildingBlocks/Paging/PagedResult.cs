namespace RezSaaS.BuildingBlocks.Paging;

// Tum liste (get-all) uclarinin ORTAK sayfalama zarfi. Offset stratejisi (page/pageSize +
// TotalCount) -> panel/admin sayfa-numarali gezinme. (Cok yuksek hacimli zaman-akislari icin
// ileride keyset cursor eklenebilir; offset MVP olceginde yeterli ve index'lerle desteklenir.)
public sealed record PagedResult<T>(
    IReadOnlyCollection<T> Items,
    int TotalCount,
    int Page,
    int PageSize)
{
    // Daha fazla sayfa var mi (frontend "sonraki" butonu icin).
    public bool HasMore => (long)Page * PageSize < TotalCount;
}

// page/pageSize normalize + kelepceleme (negatif/asiri deger savunmasi).
public static class PageRequest
{
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 100;

    public static (int Page, int PageSize, int Skip) Normalize(
        int? page,
        int? pageSize,
        int defaultPageSize = DefaultPageSize,
        int maxPageSize = MaxPageSize)
    {
        int normalizedPage = Math.Max(page ?? 1, 1);
        int normalizedSize = Math.Clamp(pageSize ?? defaultPageSize, 1, maxPageSize);
        return (normalizedPage, normalizedSize, (normalizedPage - 1) * normalizedSize);
    }
}
