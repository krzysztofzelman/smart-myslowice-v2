using System.Diagnostics;
using System.Text;

namespace SmartMyslowice.Api.Services;

// Only the Dashboard launch profile starts the local JavaScript servers.
internal sealed class DashboardService(
    IWebHostEnvironment environment,
    IHostApplicationLifetime lifetime,
    ILogger<DashboardService> logger) : IHostedService, IDisposable
{
    private readonly Process dashboard = new()
    {
        StartInfo = new ProcessStartInfo("node", "--preserve-symlinks run-vite.mjs dev-dashboard.mjs")
        {
            WorkingDirectory = Path.GetFullPath("../../frontend", environment.ContentRootPath),
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            StandardOutputEncoding = Encoding.UTF8,
            RedirectStandardError = true,
            StandardErrorEncoding = Encoding.UTF8
        },
        EnableRaisingEvents = true
    };

    public async Task StartAsync(CancellationToken cancellationToken)
    {
        var ready = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        dashboard.OutputDataReceived += (_, args) =>
        {
            if (args.Data == "DASHBOARD_READY")
                ready.TrySetResult();
            else if (args.Data is not null)
                logger.LogInformation("{Message}", args.Data);
        };
        dashboard.ErrorDataReceived += (_, args) =>
        {
            if (args.Data is not null)
                logger.LogWarning("{Message}", args.Data);
        };
        dashboard.Exited += (_, _) =>
        {
            if (lifetime.ApplicationStopping.IsCancellationRequested)
                return;

            logger.LogError("Dashboard process exited with code {ExitCode}", dashboard.ExitCode);
            ready.TrySetException(new InvalidOperationException("Dashboard failed to start. Check Node.js and ports 3001 and 5173."));
            lifetime.StopApplication();
        };

        dashboard.Start();
        dashboard.BeginOutputReadLine();
        dashboard.BeginErrorReadLine();
        await ready.Task.WaitAsync(TimeSpan.FromSeconds(60), cancellationToken);

        // Kestrel starts after hosted services. Let Vite open the browser only
        // once ASP.NET Core is also listening.
        lifetime.ApplicationStarted.Register(() =>
        {
            if (!dashboard.HasExited)
                dashboard.StandardInput.WriteLine("OPEN");
        });
    }

    public async Task StopAsync(CancellationToken cancellationToken)
    {
        dashboard.StandardInput.Close();
        await dashboard.WaitForExitAsync(cancellationToken);
    }

    public void Dispose() => dashboard.Dispose();
}
