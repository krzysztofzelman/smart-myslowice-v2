using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.Services
{
    public class EcoService
    {
        private readonly IReadOnlyList<EcoPointDto> ecoPoints =
        [
            new EcoPointDto
            {
                Id = 1,
                Name = "PSZOK Mysłowice Północ",
                Type = "PSZOK",
                Address = "ul. Karola Miarki 38, Mysłowice",
                Hours = "Pon-Pt 12:00-20:00, Sob 8:00-16:00",
                Phone = "32 222 22 19",
                Accepts = "Elektrośmieci, meble, gruz, opony, tekstylia",
                Coordinates = new Coordinates(50.230722, 19.134722)
            },
            new EcoPointDto
            {
                Id = 2,
                Name = "PSZOK Mysłowice Południe",
                Type = "PSZOK",
                Address = "ul. Piaskowa, Mysłowice",
                Hours = "Pon-Pt 8:00-16:00",
                Phone = "32 222 22 19",
                Accepts = "Elektrośmieci, meble, gruz, opony, tekstylia",
                Coordinates = new Coordinates(50.201583, 19.177315)
            },
            new EcoPointDto
            {
                Id = 3,
                Name = "Apteki w Mysłowicach",
                Type = "Apteki",
                Address = "Różne lokalizacje w mieście",
                Hours = "Godziny otwarcia aptek",
                Phone = "",
                Accepts = "Przeterminowane leki – sprawdź dostępność zbiórki w aptece",
                Coordinates = null
            }
        ];

        public IReadOnlyList<EcoPointDto> GetAll()
        {
            return ecoPoints;
        }
    }
}