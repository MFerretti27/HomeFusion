<p align="center">
  <img src="assets/homefusion.svg" alt="HomeFusion: configurable Jellyfin home screen rows" width="100%">
</p>

<h1 align="center">HomeFusion</h1>

<p align="center">Customize your Jellyfin Web home screen with genres, ratings, release dates, and collections.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Jellyfin-12.4-AA5CC3?logo=jellyfin&amp;logoColor=white&amp;labelColor=black" alt="Targets Jellyfin 12.4">
  <img src="https://img.shields.io/badge/.NET-10-512BD4?logo=dotnet&amp;logoColor=white&amp;labelColor=black" alt="Built for .NET 10">
  <a href="https://github.com/MFerretti27/HomeFusion/releases"><img src="https://img.shields.io/github/downloads/MFerretti27/HomeFusion/total?label=downloads&amp;logo=github&amp;labelColor=black&amp;color=00B3A4" alt="Total GitHub release downloads"></a>
  <a href="https://github.com/MFerretti27/HomeFusion/actions/workflows/ci.yml"><img src="https://github.com/MFerretti27/HomeFusion/actions/workflows/ci.yml/badge.svg" alt="Checks on main"></a>
  <a href="https://github.com/MFerretti27/HomeFusion/commits/main/"><img src="https://img.shields.io/github/last-commit/MFerretti27/HomeFusion/main?label=updated&amp;labelColor=black&amp;color=00A4DC" alt="Last commit on main"></a>
</p>

<p align="center">
	<img src="https://img.shields.io/badge/Jellyfin-12.4-AA5CC3?logo=jellyfin&amp;logoColor=white&amp;labelColor=black" alt="Targets Jellyfin 12.4">
	<img src="https://img.shields.io/badge/.NET-10-512BD4?logo=dotnet&amp;logoColor=white&amp;labelColor=black" alt="Built for .NET 10">
	<a href="https://github.com/MFerretti27/HomeFusion/actions/workflows/ci.yml">
		<img src="https://img.shields.io/github/actions/workflow/status/MFerretti27/HomeFusion/ci.yml?branch=main&amp;label=checks&amp;logo=github&amp;labelColor=black" alt="Checks on main">
	</a>
	<a href="https://github.com/MFerretti27/HomeFusion/releases">
		<img src="https://img.shields.io/github/downloads/MFerretti27/HomeFusion/total?label=downloads&amp;logo=github&amp;labelColor=black&amp;color=00B3A4" alt="Total GitHub release downloads">
	</a>
	<a href="https://github.com/MFerretti27/HomeFusion/commits/main/">
		<img src="https://img.shields.io/github/last-commit/MFerretti27/HomeFusion/main?label=updated&amp;labelColor=black&amp;color=00A4DC" alt="Last commit on main">
	</a>
</p>

<p align="center">
	<a href="#install">Install</a> ·
	<a href="#screenshots">Screenshots</a> ·
	<a href="#settings">Settings</a> ·
	<a href="#development">Development</a> ·
	<a href="#recommended-plugins">Recommended plugins</a> ·
	<a href="#support">Support</a>
</p>

## Using HomeFusion

Jellyfin that adds four configurable card rows to the Jellyfin Web home screen:

HomeFusion adds configurable card rows to the Jellyfin Web home screen. It uses Jellyfin's native overflow card layout and coordinates artwork across enabled rows.

- **Genres:** one card per visible genre, with hidden genres, combined similar genres, randomization, limits, and Movie/TV Show filters.
- **Ratings:** browse Top 50 titles and rating bands, with independent Movie/TV Show filters.
- **Release Date:** browse the latest titles and decade-based groups, with independent Movie/TV Show filters.
- **Collections:** show collections visible to the signed-in user, with portrait cards, randomization, limits, and View All support.
- **Home placement:** choose top, bottom, or a supported position around native Jellyfin sections.
- **Interface tweaks:** hide SyncPlay or Cast controls, round cards, tidy My Media, and hide movie years.

Cards across enabled rows coordinate artwork selection to maximize unique images. When artwork is exhausted, reuse is allowed and placeholders are used only when no artwork is available.

> [!IMPORTANT]
> HomeFusion targets **Jellyfin 12.4 / .NET 10** and modifies the classic Jellyfin Web home screen. Native mobile and TV apps are not modified. Compatibility with older Jellyfin releases is not guaranteed.

## Installation

1. Open **Dashboard > Plugins > Repositories** in Jellyfin.
2. Add a repository with this URL:

   ```text
   https://raw.githubusercontent.com/MFerretti27/JellyfinPluginManifest/main/manifest.json
   ```

3. Open **Catalog**, find **HomeFusion**, and install it.
4. Restart Jellyfin, refresh Jellyfin Web, and open Home.
5. Open **Dashboard > Plugins > HomeFusion** to configure it.

## Screenshots

<p align="center">
  <img width="600" height="300" alt="Screenshot 2026-11-10 at 8 47 10 PM" src="https://github.com/user-attachments/assets/b7d1a66e-9d8e-435d-8f82-5c315a8ce70f">
</p>

## Settings

Open **Dashboard > Plugins > Home Fusion** as an administrator. Settings apply server-wide.

| Setting | Default | Description |
| --- | --- | --- |
| Enable Home Fusion | On | Turns all HomeFusion rows and interface tweaks on or off. |
| Genres row | On | Enables one card per visible genre. |
| Randomize genre cards | On | Shuffles genres when Home loads. |
| Maximum Genre Cards on Home | 0 | Maximum cards on Home; 0 means unlimited. View All always shows every visible genre. |
| Hide genre card title counts | On | Hides title counts on Genre cards and in the Genre grid. |
| Include movies in Genres | On | Includes movies when building this row. |
| Include TV shows in Genres | Off | Includes TV shows when building this row. |
| Combine similar genres | Off | Merges Action/Adventure, Science Fiction variants, and War & Politics into parent cards. |
| Ratings row | On | Enables Top 50 and rating-band cards. |
| Hide rating card title counts | On | Hides title counts on Rating cards and in the Rating grid. |
| Include movies in Ratings | On | Includes movies when building this row. |
| Include TV shows in Ratings | Off | Includes TV shows when building this row. |
| Release Date row | On | Enables Latest and decade cards. |
| Hide release date card title counts | On | Hides title counts on Release Date cards and in the Release Date grid. |
| Include movies in Release Date | On | Includes movies when building this row. |
| Include TV shows in Release Date | Off | Includes TV shows when building this row. |
| Collections row | On | Enables collection cards for the signed-in user. |
| Randomize collection cards | On | Shuffles collections when Home loads. |
| Maximum Collection Cards on Home | 0 | Maximum cards on Home; 0 means unlimited. View All always shows every collection. |
| Hide collection card title counts | On | Hides title counts on Collection cards and in the Collection grid. |
| Hidden genres | None | Hides selected genres and removes their cards. |

Genres, Ratings, and Release Date have independent Movie/TV Show filters. Each row requires at least one enabled media type. Collections are loaded separately for the signed-in user and are not controlled by these filters.

### Positions

Every row can be placed:

- At the top of Home
- After My Media
- After Continue Watching
- After Latest Media
- After Next Up
- After Continue Listening
- After Continue Reading
- After Live TV
- After Active Recordings
- At the bottom of Home

If Jellyfin cannot find a configured native section, the row falls back to the bottom.

### Interface tweaks

These optional tweaks are off by default:

- Hide SyncPlay
- Hide Cast / Play On
- Round card corners
- Hide the My Media title
- Hide My Media card text
- Hide standalone movie years

## Common questions

### Why is a genre missing?

Check the row's Movie/TV Show filters, the hidden genre list, and whether the genre appears on items included in that section. Combining genres also merges matching source genres into their parent card.

### Why are title counts missing?

The title-count setting is configured separately for each section. Enable or disable it under the corresponding row's settings.

### Why are fewer cards shown on Home?

The maximum-card setting is the per-row Home limit. It does not limit View All. Set the value to `0` for unlimited cards.

### How do I disable HomeFusion completely?

Turn off **Enable Home Fusion**, save, and refresh Jellyfin Web. The plugin rows and interface tweaks are removed. Your settings remain available if you enable it again.

### Where can I report a problem?

Open an [issue](https://github.com/MFerretti27/HomeFusion/issues) and include your Jellyfin version, client, steps to reproduce, and relevant browser console errors. Do not post tokens or private information.

## Building from source

Install Node.js 22 or newer and the .NET 10 SDK, then run:

```sh
npm ci
npm run check
npm test
dotnet test tests/HomeFusion.Tests/HomeFusion.Tests.csproj
npm run build:plugin
```

## Recommended plugins

After using Jellyfin for more than seven years, here are some community plugins and projects I recommend for customizing your setup:

- [StudioHubs](https://github.com/MFerretti27/StudioHubs)
- [DailySpotlight](https://github.com/MFerretti27/DailySpotlight)
- [HomeFusion](https://github.com/MFerretti27/HomeFusion)
- [Jellyfin Enhanced Search](https://github.com/MFerretti27/JellyfinEnhancedSearch)
- [Jellyfin Enhanced](https://github.com/n00bcodr/Jellyfin-Enhanced/blob/main/README.md)
- [Discord Notifier](https://github.com/cedev-1/jellyfin-plugin-DiscordNotifier)

List of known other Great Plugins:
[awesome-jellyfin](https://github.com/awesome-jellyfin/awesome-jellyfin)

## Support

- **Issues:** [GitHub Issues](../../issues)
- **Community:** [Jellyfin Forums](https://forum.jellyfin.org/)
