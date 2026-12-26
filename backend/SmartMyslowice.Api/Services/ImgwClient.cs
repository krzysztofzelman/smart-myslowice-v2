using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.Services
{
    public class ImgwClient
    {
        private const string ImgwUrl = "https://danepubliczne.imgw.pl/api/data/hydro/";
        private readonly IHttpClientFactory _httpClientFactory;

        public async Task<List<ImgwStation>> GetStationsAsync()
        {
            HttpClient client = _httpClientFactory.CreateClient();

            return await client.GetFromJsonAsync<List<ImgwStation>>(ImgwUrl)
                ?? new List<ImgwStation>();
        }

        public ImgwClient(IHttpClientFactory httpClientFactory)
        {
            _httpClientFactory = httpClientFactory;
        }
    }
}
