namespace RezSaaS.Modules.Organization.Application;

// Canli arama (typeahead) icin HAFIF gorunum. SummaryView'in aksine Branches'ten
// City/District korelasyonlu alt-sorgusu YOK -> tus basina ucuz.
public sealed record PublicBusinessSuggestView(
    string Slug,
    string DisplayName,
    string CategoryKey);
