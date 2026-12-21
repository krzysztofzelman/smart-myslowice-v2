namespace SmartMyslowice.Api.DTOs
{
    public class WaterLevelDto
    {
        public required string Id { get; set; }
        public required string Name { get; set; }
        public required string River { get; set; }
        public string? Province { get; set; }
        public int? Level { get; set; }
        public int? WarningLevel { get; set; }
        public int? AlarmLevel { get; set; }

        public string? MeasuredAt { get; set; }

        public required string Status { get; set; }

        public double[]? Coordinates { get; set; }

        public int? Dist { get; set; }

    }
}
