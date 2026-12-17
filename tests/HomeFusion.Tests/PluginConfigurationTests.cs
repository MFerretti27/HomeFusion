using System.Xml.Serialization;
using Jellyfin.Plugin.HomeFusion.Configuration;
using Xunit;

namespace HomeFusion.Tests;

public sealed class PluginConfigurationTests
{
    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(true, true)]
    [InlineData(false, false)]
    public void LegacyMediaFiltersAreUsedWhenSectionSettingsAreAbsent(bool movies, bool series)
    {
        var config = Deserialize($"<PluginConfiguration><IncludeMovies>{movies.ToString().ToLowerInvariant()}</IncludeMovies><IncludeSeries>{series.ToString().ToLowerInvariant()}</IncludeSeries></PluginConfiguration>");

        Assert.Equal(movies, config.GenreIncludeMovies);
        Assert.Equal(movies, config.RatingIncludeMovies);
        Assert.Equal(movies, config.ReleaseIncludeMovies);
        Assert.Equal(series, config.GenreIncludeSeries);
        Assert.Equal(series, config.RatingIncludeSeries);
        Assert.Equal(series, config.ReleaseIncludeSeries);
    }

    [Fact]
    public void ExplicitMediaFiltersOverrideLegacySettingsAndSurviveSerialization()
    {
        var config = Deserialize("<PluginConfiguration><GenreIncludeMovies>true</GenreIncludeMovies><RatingIncludeSeries>false</RatingIncludeSeries><IncludeMovies>false</IncludeMovies><IncludeSeries>true</IncludeSeries></PluginConfiguration>");
        Assert.True(config.GenreIncludeMovies);
        Assert.False(config.RatingIncludeSeries);
        Assert.False(config.RatingIncludeMovies);
        Assert.True(config.GenreIncludeSeries);
        config.ReleaseIncludeMovies = true;
        config.ReleaseIncludeSeries = false;

        var serializer = new XmlSerializer(typeof(PluginConfiguration));
        using var writer = new StringWriter();
        serializer.Serialize(writer, config);
        var restored = Deserialize(writer.ToString());
        Assert.True(restored.GenreIncludeMovies);
        Assert.False(restored.RatingIncludeMovies);
        Assert.True(restored.ReleaseIncludeMovies);
        Assert.True(restored.GenreIncludeSeries);
        Assert.False(restored.RatingIncludeSeries);
        Assert.False(restored.ReleaseIncludeSeries);
        Assert.True(new PluginConfiguration().GenreIncludeMovies);
        Assert.False(new PluginConfiguration().GenreIncludeSeries);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void LegacyTitleCountSettingIsUsedWhenSectionSettingsAreAbsent(bool hidden)
    {
        var config = Deserialize($"<PluginConfiguration><HideTitleCounts>{hidden.ToString().ToLowerInvariant()}</HideTitleCounts></PluginConfiguration>");

        Assert.Equal(hidden, config.HideGenreTitleCounts);
        Assert.Equal(hidden, config.HideRatingTitleCounts);
        Assert.Equal(hidden, config.HideReleaseTitleCounts);
        Assert.Equal(hidden, config.HideCollectionTitleCounts);
    }

    [Fact]
    public void ExplicitSectionSettingsOverrideLegacySettingAndSurviveSerialization()
    {
        var config = Deserialize("<PluginConfiguration><HideGenreTitleCounts>true</HideGenreTitleCounts><HideTitleCounts>false</HideTitleCounts></PluginConfiguration>");
        Assert.True(config.HideGenreTitleCounts);
        Assert.False(config.HideRatingTitleCounts);
        config.HideRatingTitleCounts = true;

        var serializer = new XmlSerializer(typeof(PluginConfiguration));
        using var writer = new StringWriter();
        serializer.Serialize(writer, config);
        var restored = Deserialize(writer.ToString());
        Assert.True(restored.HideGenreTitleCounts);
        Assert.True(restored.HideRatingTitleCounts);
        Assert.False(restored.HideReleaseTitleCounts);
        Assert.False(restored.HideCollectionTitleCounts);
        Assert.True(new PluginConfiguration().HideGenreTitleCounts);
    }

    private static PluginConfiguration Deserialize(string xml)
    {
        var serializer = new XmlSerializer(typeof(PluginConfiguration));
        using var reader = new StringReader(xml);
        return (PluginConfiguration)serializer.Deserialize(reader)!;
    }
}
