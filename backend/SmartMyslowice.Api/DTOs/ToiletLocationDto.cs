namespace SmartMyslowice.Api.DTOs
{
    public class ToiletLocationDto
    {
        public int Id { get; set; }
        public required string Name { get; set; }
        public required string Address { get; set; }
        public required string Access { get; set; }
        public bool? Paid { get; set; }
    }
}
