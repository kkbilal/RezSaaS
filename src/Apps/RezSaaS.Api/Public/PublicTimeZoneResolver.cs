using RezSaaS.BuildingBlocks.Time;

namespace RezSaaS.Api.PublicApi;

public static class PublicTimeZoneResolver
{
    public static DateTimeOffset ConvertLocalToUtc(
        DateTime localTime,
        TimeZoneInfo timeZoneInfo)
    {
        DateTime utcDateTime = TimeZoneInfo.ConvertTimeToUtc(localTime, timeZoneInfo);
        return new DateTimeOffset(utcDateTime, TimeSpan.Zero);
    }

    // Gun siniri gibi "mutlaka bir UTC ani gereken" donusumler icin: yerel saat DST boslugundaysa
    // (gercekte yok) ilk gecerli yerel ana ilerletilir; exception firlatmaz.
    public static DateTimeOffset ConvertLocalToUtcLenient(
        DateTime localTime,
        TimeZoneInfo timeZoneInfo)
    {
        DateTime candidate = localTime;
        for (int step = 0; step < 24 * 4 * 2 && timeZoneInfo.IsInvalidTime(candidate); step++)
        {
            candidate = candidate.AddMinutes(15);
        }

        return ConvertLocalToUtc(candidate, timeZoneInfo);
    }

    public static DateTime ConvertUtcToLocal(
        DateTimeOffset utcTime,
        TimeZoneInfo timeZoneInfo)
    {
        return TimeZoneInfo.ConvertTime(utcTime, timeZoneInfo).DateTime;
    }

    // Ciftyonlu cozum mantigi ortak katmana (BuildingBlocks/TimeZoneResolution) tasindi;
    // ayni mantik sube olustururken de (Organization) dogrulama/normalizasyon icin gerekiyordu.
    // Burada sadece delege ediyoruz -- kod tek yerde yasar.
    public static bool TryFind(
        string timeZoneId,
        out TimeZoneInfo? timeZoneInfo)
    {
        return TimeZoneResolution.TryFind(timeZoneId, out timeZoneInfo);
    }
}
