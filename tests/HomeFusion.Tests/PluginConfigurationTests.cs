using System.Xml.Serialization;
using Jellyfin.Plugin.HomeFusion.Configuration;
using Xunit;

namespace HomeFusion.Tests;

public sealed class PluginConfigurationTests
{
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
