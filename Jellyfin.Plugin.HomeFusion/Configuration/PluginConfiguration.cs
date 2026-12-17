using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.HomeFusion.Configuration;

public sealed class PluginConfiguration : BasePluginConfiguration
{
    private bool? _hideGenreTitleCounts;
    private bool? _hideRatingTitleCounts;
    private bool? _hideReleaseTitleCounts;
    private bool? _hideCollectionTitleCounts;
    private bool? _genreIncludeMovies;
    private bool? _genreIncludeSeries;
    private bool? _ratingIncludeMovies;
    private bool? _ratingIncludeSeries;
    private bool? _releaseIncludeMovies;
    private bool? _releaseIncludeSeries;

    public bool Enabled { get; set; } = true;
    public bool ShowGenres { get; set; } = true;
    public bool RandomizeGenres { get; set; } = true;
    public int MaxGenres { get; set; }
    public bool CombineSimilarGenres { get; set; }

    public string HiddenGenres { get; set; } = string.Empty;
    public string GenresPosition { get; set; } = "bottom";
    public bool ShowRatings { get; set; } = true;
    public string RatingsPosition { get; set; } = "bottom";
    public bool ShowReleaseDates { get; set; } = true;
    public string ReleaseDatesPosition { get; set; } = "bottom";
    public bool ShowCollections { get; set; } = true;
    public bool RandomizeCollections { get; set; } = true;
    public int MaxCollections { get; set; }
    public string CollectionsPosition { get; set; } = "bottom";
    public bool IncludeMovies { get; set; } = true;
    public bool IncludeSeries { get; set; }
    public bool GenreIncludeMovies { get => _genreIncludeMovies ?? IncludeMovies; set => _genreIncludeMovies = value; }
    public bool GenreIncludeSeries { get => _genreIncludeSeries ?? IncludeSeries; set => _genreIncludeSeries = value; }
    public bool RatingIncludeMovies { get => _ratingIncludeMovies ?? IncludeMovies; set => _ratingIncludeMovies = value; }
    public bool RatingIncludeSeries { get => _ratingIncludeSeries ?? IncludeSeries; set => _ratingIncludeSeries = value; }
    public bool ReleaseIncludeMovies { get => _releaseIncludeMovies ?? IncludeMovies; set => _releaseIncludeMovies = value; }
    public bool ReleaseIncludeSeries { get => _releaseIncludeSeries ?? IncludeSeries; set => _releaseIncludeSeries = value; }
    public bool HideGenreTitleCounts { get => _hideGenreTitleCounts ?? HideTitleCounts; set => _hideGenreTitleCounts = value; }
    public bool HideRatingTitleCounts { get => _hideRatingTitleCounts ?? HideTitleCounts; set => _hideRatingTitleCounts = value; }
    public bool HideReleaseTitleCounts { get => _hideReleaseTitleCounts ?? HideTitleCounts; set => _hideReleaseTitleCounts = value; }
    public bool HideCollectionTitleCounts { get => _hideCollectionTitleCounts ?? HideTitleCounts; set => _hideCollectionTitleCounts = value; }
    public bool HideTitleCounts { get; set; } = true;
    public bool HideSyncPlay { get; set; }
    public bool HideCast { get; set; }
    public bool RoundedPosters { get; set; }
    public bool HideMyMediaTitle { get; set; }
    public bool HideCardSecondaryText { get; set; }
    public bool HideMyMediaCardText { get; set; }
}
