namespace SmartMyslowice.Api.Services
{
    public class WaterLevelService
    {

        public string GetWaterLevelStatus(decimal waterLevel, decimal warningLevel, decimal alarmLevel)
        {
            if (waterLevel >= alarmLevel)
            {
                return "Alarm";
            }
            else if (waterLevel >= warningLevel)
            {
                return "Warning";
            }
            else
            {
                return "Normal";
            }

        }
        public string GetWaterLevelTrend(decimal previousLevel, decimal currentLevel)
        {
            if (previousLevel > currentLevel)
            {
                return "Falling";
            }

            else if (previousLevel < currentLevel)
            {
                return "Rising";
            }

            else
            {
                return "Steady";
            }          

        }
        public decimal CalculateWaterLevelChange(decimal previousLevel, decimal currentLevel)
        {
            return currentLevel - previousLevel;
        }
    }
}