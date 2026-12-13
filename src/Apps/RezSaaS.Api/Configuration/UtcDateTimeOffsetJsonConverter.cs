using System.Text.Json;
using System.Text.Json.Serialization;

namespace RezSaaS.Api.Configuration;

/// <summary>
/// Normalizes every incoming JSON DateTimeOffset to UTC (Npgsql timestamptz accepts only
/// offset 0) and rejects values without an explicit offset ("Z" or "+hh:mm"), because the
/// server-local interpretation of such values would be ambiguous. A JsonException surfaces as
/// a 400 INVALID_REQUEST_BODY. Output is written unchanged.
/// </summary>
public sealed class UtcDateTimeOffsetJsonConverter : JsonConverter<DateTimeOffset>
{
    public override DateTimeOffset Read(
        ref Utf8JsonReader reader,
        Type typeToConvert,
        JsonSerializerOptions options)
    {
        if (reader.TokenType != JsonTokenType.String)
        {
            throw new JsonException("DateTimeOffset value must be an ISO 8601 string.");
        }

        string? raw = reader.GetString();

        if (raw is null || !HasExplicitOffset(raw))
        {
            throw new JsonException("DateTimeOffset value must include a UTC offset.");
        }

        if (!reader.TryGetDateTimeOffset(out DateTimeOffset value))
        {
            throw new JsonException("DateTimeOffset value is not a valid ISO 8601 string.");
        }

        return value.ToUniversalTime();
    }

    public override void Write(
        Utf8JsonWriter writer,
        DateTimeOffset value,
        JsonSerializerOptions options)
    {
        writer.WriteStringValue(value);
    }

    private static bool HasExplicitOffset(string raw)
    {
        string value = raw.Trim();
        int timeSeparator = value.IndexOfAny(['T', 't']);

        if (timeSeparator < 0)
        {
            return false;
        }

        if (value.EndsWith('Z') || value.EndsWith('z'))
        {
            return true;
        }

        int signIndex = value.LastIndexOfAny(['+', '-']);

        return signIndex > timeSeparator;
    }
}
