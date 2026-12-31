using System.Text.Encodings.Web;
using System.Text.Unicode;
using SmartMyslowice.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers().AddJsonOptions(options =>
{
    // Keep Polish text and punctuation readable in the UTF-8 response.
    options.JsonSerializerOptions.Encoder = JavaScriptEncoder.Create(
        UnicodeRanges.BasicLatin, UnicodeRanges.Latin1Supplement,
        UnicodeRanges.LatinExtendedA, UnicodeRanges.GeneralPunctuation);
});
builder.Services.AddProblemDetails();
builder.Services.AddHealthChecks();
builder.Services.AddOpenApi();
builder.Services.AddHttpClient();
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<ImgwClient>();
builder.Services.AddSingleton<AedService>();
builder.Services.AddSingleton<WaterLevelService>();
builder.Services.AddSingleton<GiosClient>();
builder.Services.AddSingleton<AirlyClient>();
builder.Services.AddSingleton<AirQualityService>();
builder.Services.AddSingleton<AirHistoryService>();
builder.Services.AddSingleton<EcoService>();
builder.Services.AddSingleton<ToiletService>();
builder.Services.AddSingleton<WeatherService>();
builder.Services.AddHttpClient("OpenWeather").RemoveAllLoggers();

if (builder.Environment.IsDevelopment() && builder.Configuration.GetValue<bool>("Dashboard:Enabled"))
{
    builder.Services.AddHostedService<DashboardService>();
}

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapHealthChecks("/health");
app.MapControllers();
app.Run();

public partial class Program;
