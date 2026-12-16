using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.HomeFusion.Configuration;

public sealed class PluginConfiguration : BasePluginConfiguration
{
    private bool? _hideGenreTitleCounts;
    private bool? _hideRatingTitleCounts;
    private bool? _hideReleaseTitleCounts;
    private bool? _hideCollectionTitleCounts;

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
    public bool GenreIncludeMovies { get; set; } = true;
    public bool GenreIncludeSeries { get; set; }
    public bool RatingIncludeMovies { get; set; } = true;
    public bool RatingIncludeSeries { get; set; }
    public bool ReleaseIncludeMovies { get; set; } = true;
    public bool ReleaseIncludeSeries { get; set; }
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
