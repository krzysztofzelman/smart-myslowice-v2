using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.DTOs
{
    public class EcoPointDto
    {
        public int Id { get; set; }
        public required string Name { get; set; }
        public required string Type { get; set; }
        public required string Address { get; set; }
        public required string Hours { get; set; }
        public required string Phone { get; set; }
        public required string Accepts { get; set; }
        public Coordinates? Coordinates { get; set; }
    }
}