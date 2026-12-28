using SmartMyslowice.Api.DTOs;
using System.Security.Cryptography;

namespace SmartMyslowice.Api.Services
{
    public class ToiletService
    {
        private readonly IReadOnlyList<ToiletLocationDto> toilets =
        [
            new ToiletLocationDto
            {
                Id = 1,
                Name = "Dworzec PKP",
                Address = "Dworzec PKP, Mysłowice",
                Access = "Dostępność do potwierdzenia",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 2,
                Name = "Urząd Miasta",
                Address = "ul. Powstańców 1",
                Access = "Pon 7:30-17:00, Wt-Czw 7:30-15:30, Pt 7:30-14:00",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 3,
                Name = "MOSiR",
                Address = "ul. Bończyka 32z",
                Access = "Godziny otwarcia obiektu",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 4,
                Name = "Kaufland",
                Address = "ul. Fryderyka Chopina 1",
                Access = "Godziny otwarcia sklepu",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 5,
                Name = "Stacja BP Magnolia",
                Address = "ul. Katowicka",
                Access = "Dostępność do potwierdzenia",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 6,
                Name = "Stacja Orlen",
                Address = "ul. Oświęcimska 50",
                Access = "Dostępność do potwierdzenia",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 7,
                Name = "Stacja Shell",
                Address = "ul. Katowicka 45",
                Access = "Dostępność do potwierdzenia",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 8,
                Name = "Stacja Orlen",
                Address = "ul. Katowicka",
                Access = "Dostępność do potwierdzenia",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 9,
                Name = "Karuzela Mysłowice (dawny Quick Park)",
                Address = "ul. Katowicka 64",
                Access = "Pon-Sob 9:00-21:00",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 10,
                Name = "Park Słupna",
                Address = "ul. Stadionowa 1",
                Access = "Dostępność sezonowa",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 11,
                Name = "MOK Mysłowice",
                Address = "ul. Grunwaldzka 7",
                Access = "Godziny działalności obiektu",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 12,
                Name = "MOK Brzezinka",
                Address = "ul. Laryska 5",
                Access = "Godziny działalności obiektu",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 13,
                Name = "MOK Brzęczkowice",
                Address = "ul. F. Kawy 12",
                Access = "Godziny działalności obiektu",
                Paid = null
            },
            new ToiletLocationDto
            {
                Id = 14,
                Name = "McDonald's",
                Address = "ul. Katowicka 64A",
                Access = "Dla klientów w godzinach otwarcia",
                Paid = null
            }
        ];
        public IReadOnlyList<ToiletLocationDto> GetAll()
        {
            return toilets;
        }
    }
}