using SmartMyslowice.Api.DTOs;

namespace SmartMyslowice.Api.Services;

public sealed class AedService
{
    private readonly IReadOnlyList<AedLocation> locations =
    [
        new(1, "Mysłowickie Centrum Zdrowia – Szpital", "ul. Mikołowska 1, 41-400 Mysłowice",
            new(50.2396846, 19.1373742), "24/7", "Defibrylator przy Izbie Przyjęć szpitala"),
        new(2, "Urząd Miasta Mysłowice", "ul. Powstańców 1, 41-400 Mysłowice",
            new(50.2409042, 19.1415714), "Pon–Pt 7:30–17:00", "Defibrylator w holu głównym urzędu"),
        new(3, "MOSiR – Hala Sportowa", "ul. Bończyka 32z, 41-400 Mysłowice",
            new(50.2459527, 19.1143236), "Pon–Pt 7:00–15:00", "Defibrylator przy recepcji hali sportowej"),
        new(4, "Straż Miejska", "ul. Strażacka 7, 41-400 Mysłowice",
            new(50.2400854, 19.1428678), "Codziennie 6:00–22:00", "Defibrylator w siedzibie Straży Miejskiej"),
        new(5, "Biblioteka Miejska – Filia Brzezinka", "ul. Laryska 5, 41-404 Mysłowice",
            new(50.2039125, 19.1571627), "Pon–Pt 10:00–18:00", "Defibrylator w holu biblioteki"),
        new(6, "Dworzec PKP Mysłowice", "Dworzec PKP, 41-400 Mysłowice",
            new(50.237775, 19.1406167), "24/7", "Defibrylator na głównym holu dworca"),
        new(7, "Szpital nr 2 im. dr. T. Boczonia", "ul. Bytomska 41, 41-400 Mysłowice",
            new(50.2471739, 19.1330167), "24/7", "Defibrylator przy Izbie Przyjęć i SOR"),
        new(8, "OSP Janów", "ul. Bolesława Chrobrego 11, 41-406 Mysłowice",
            new(50.2396024, 19.1145707), "24/7", "Na zewnątrz budynku OSP Janów"),
        new(9, "Bank ING", "ul. Powstańców 1, 41-400 Mysłowice",
            new(50.242107, 19.1418073), "Brak danych", "Na wyposażeniu banku ING"),
        new(10, "OSP Kosztowy", "ul. Górnicza, Mysłowice-Kosztowy",
            new(50.1889724, 19.151563), "24/7", "Na zewnętrznej ścianie remizy, zielona kapsuła Rotaid"),
        new(11, "Przedszkole nr 6", "Mysłowice",
            new(50.2157209, 19.1569921), "24/7", "Kapsuła przy wejściu frontowym budynku"),
        new(12, "PSP Mysłowice – mobilny AED", "Mysłowice",
            new(50.2337007, 19.1188436), "24/7", "Mobilny AED na samochodzie ratowniczym PSP"),
        new(13, "Lodowisko / Boiska siatkówki", "Mysłowice",
            new(50.2261356, 19.1441696), "Pon–Sob 9:00–20:00", "Na drewnianym domku, po lewej stronie od wejścia"),
        new(14, "Przychodnia Bracka – Unia Bracka", "Mysłowice",
            new(50.1878307, 19.1046811), "W godzinach otwarcia", "W Przychodni Brackiej, gabinet nr 3"),
    ];

    public IReadOnlyList<AedLocation> GetAll() => locations;

    public int GetTotalCount()
    {
        return locations.Count;
    }
    public int CountAvailable24Hours()
    {
        int count = 0;

        foreach (var location in locations)
        {
            if (location.Access == "24/7")
            {
                count++;
            }
        }

        return count;
    }


}