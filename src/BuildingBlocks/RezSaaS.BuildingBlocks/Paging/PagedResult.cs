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

    // Asiri buyuk page (ornegin int.MaxValue) (page - 1) * size carpiminda int tasmasina ve
    // negatif OFFSET'e (PostgreSQL 2201X -> HTTP 500) yol aciyordu. Ust sinir: bunun otesi
    // zaten bos sayfa dondurur.
    public const int MaxPage = 100_000;

    public static (int Page, int PageSize, int Skip) Normalize(
        int? page,
        int? pageSize,
        int defaultPageSize = DefaultPageSize,
        int maxPageSize = MaxPageSize)
    {
        int normalizedPage = ClampPage(page);
        int normalizedSize = Math.Clamp(pageSize ?? defaultPageSize, 1, maxPageSize);
        return (normalizedPage, normalizedSize, ComputeSkip(normalizedPage, normalizedSize));
    }

    public static int ClampPage(int? page)
    {
        return Math.Clamp(page ?? 1, 1, MaxPage);
    }

    // Tasmasiz skip: long ile hesaplanir ve int araligina kelepcelenir.
    public static int ComputeSkip(int page, int pageSize)
    {
        long skip = ((long)Math.Max(page, 1) - 1) * Math.Max(pageSize, 1);
        return (int)Math.Min(skip, int.MaxValue);
    }
}
