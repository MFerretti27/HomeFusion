# HomeFusion

<p align="center">
	<img src="assets/homefusion.png" alt="HomeFusion — Jellyfin home screen rows" width="600">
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

Jellyfin that adds four configurable card rows to the Jellyfin Web home screen:

- **Genres** – one card per genre (Action, Comedy, Romance, …), sorted by item count.
- **Ratings** – Top 50, 8–10 Stars, 7 Stars, 6 Stars, 5 Stars, … (community rating).
- **Release Date** – Latest, 2020's, 2010's, 2000's, 1990's, … 
- **Collections** – one card per collection, sorted by name, opening its Jellyfin details page (off by default).

Cards use Jellyfin's native overflow card markup: portrait cards for Collections, landscape cards for Genres, Ratings and Release Date. Collection cards prefer poster artwork, falling back to other collection artwork when no poster exists. Clicking a genre, rating or release date card opens a grid of the matching titles; collection cards open Jellyfin's collection details page.

Cards across all enabled HomeFusion rows coordinate artwork selection to maximize unique images, preferring backdrops from matching titles (or the collection's own artwork). When distinct artwork runs out, images can repeat; folder placeholders are only used when a card has no artwork available.

## Install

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
<img width="600" height="300" alt="Screenshot 2026-11-10 at 8 47 10 PM" src="https://github.com/user-attachments/assets/b7d1a66e-9d8e-435d-8f82-5c315a8ce70f" />
</p>


## Settings

Open **Dashboard → Home Fusion** (sidebar shortcut under Plugins). For each row you can:

- enable or disable it, and
- choose where it appears: top of Home, after My Media / Continue Watching / Latest Media / Next Up / Continue Listening / Continue Reading / Live TV / Active Recordings, or bottom of Home.

You can also hide specific genres (e.g. Documentary or TV Movie) from the Genres row, randomize the order of the genre cards (shuffled on each Home load), include movies and/or series.

Enable the Collections row to show the current user's collections, independently of the movie/series filters. Its settings include a row position, an option to randomize collection order each time Home loads, and a maximum number of collections on Home (0 means unlimited). The View all button always shows every collection.

The Content settings can also hide title counts on cards across all four HomeFusion rows, including the collections grid. Counts are shown by default.

Rows sharing a position appear in this order: Collections, Genres, Ratings, Release Date.

**Interface tweaks** (all off by default): hide the SyncPlay button, hide the Cast / Play On button, round poster and card corners, hide the "My Media" section title or card labels, and hide standalone movie years on Jellyfin cards and movie years in HomeFusion grids without hiding TV show details.

## Development

```sh
npm ci
npm run build:plugin            # tests + versioned ZIP + manifest preview in artifacts/
dotnet test tests/HomeFusion.Tests/HomeFusion.Tests.csproj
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