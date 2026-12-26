using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.Services
{
    public class ImgwClient
    {
        private const string ImgwUrl = "https://danepubliczne.imgw.pl/api/data/hydro/";
        private static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(12);
        private readonly IHttpClientFactory _httpClientFactory;

        public async Task<List<ImgwStation>> GetStationsAsync()
        {
            HttpClient client = _httpClientFactory.CreateClient();

            using var timeout = new CancellationTokenSource(RequestTimeout);

            return await client.GetFromJsonAsync<List<ImgwStation>>(ImgwUrl, timeout.Token)
                ?? new List<ImgwStation>();
        }

        public ImgwClient(IHttpClientFactory httpClientFactory)
        {
            _httpClientFactory = httpClientFactory;
        }
    }
}
