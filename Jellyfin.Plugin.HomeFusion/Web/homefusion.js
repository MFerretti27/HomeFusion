/* HomeFusion - adds Genres, Ratings, Release Date and Collections rows to the Jellyfin home screen. */
(function () {
    'use strict';

    var ROW_ATTR = 'data-homefusion';
    var cache = new Map();
    var config = null;

    function api() { return window.ApiClient; }

    function esc(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function loadConfig() {
        if (config) return Promise.resolve(config);
        return api().ajax({ type: 'GET', url: api().getUrl('HomeFusion/Config'), dataType: 'json' })
            .then(function (c) { config = c; setTimeout(function () { config = null; }, 60 * 1000); return c; });
    }

    function cacheItems(serverId, userId, types, load) {
        var key = JSON.stringify([serverId, userId, types]);
        if (cache.has(key)) return Promise.resolve(cache.get(key));
        return load().then(function (res) {
            var items = res.Items || [];
            cache.set(key, items);
            setTimeout(function () { cache.delete(key); }, 10 * 60 * 1000);
            return items;
        });
    }

    function loadItems(includeMovies, includeSeries) {
        var c = api(), userId = c.getCurrentUserId();
        var types = [includeMovies ? 'Movie' : null, includeSeries ? 'Series' : null].filter(Boolean).join(',') || 'Movie';
        return cacheItems(c.serverId(), userId, types, function () { return c.getItems(userId, {
            Recursive: true,
            IncludeItemTypes: types,
            Fields: 'Genres,CommunityRating,PremiereDate,ProductionYear',
            EnableImageTypes: 'Backdrop,Primary,Thumb',
            ImageTypeLimit: 1,
            EnableUserData: true,
            EnableTotalRecordCount: false
        }); });
    }

    function shuffle(a) {
        a = a.slice();
        for (var i = a.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
    }

    function loadCollections() {
        if (!config.Rows.some(function (r) { return r.Key === 'collections' && r.Enabled; })) {
            return Promise.resolve([]);
        }
        var c = api(), userId = c.getCurrentUserId();
        return cacheItems(c.serverId(), userId, 'BoxSet', function () { return c.getItems(userId, {
            Recursive: true,
            IncludeItemTypes: 'BoxSet',
            SortBy: 'SortName',
            SortOrder: 'Ascending',
            Fields: 'ChildCount',
            EnableImageTypes: 'Backdrop,Primary,Thumb',
            ImageTypeLimit: 1,
            EnableTotalRecordCount: false
        }); });
    }

    function landscapeImage(item, width) {
        var c = api();
        if (item.BackdropImageTags && item.BackdropImageTags.length) {
            return c.getScaledImageUrl(item.Id, { type: 'Backdrop', maxWidth: width, tag: item.BackdropImageTags[0] });
        }
        if (item.ImageTags && item.ImageTags.Thumb) {
            return c.getScaledImageUrl(item.Id, { type: 'Thumb', maxWidth: width, tag: item.ImageTags.Thumb });
        }
        if (item.ImageTags && item.ImageTags.Primary) {
            return c.getScaledImageUrl(item.Id, { type: 'Primary', maxWidth: width, tag: item.ImageTags.Primary });
        }
        return null;
    }

    function posterImage(item, width) {
        if (item.ImageTags && item.ImageTags.Primary) {
            return api().getScaledImageUrl(item.Id, { type: 'Primary', maxWidth: width, tag: item.ImageTags.Primary });
        }
        return null;
    }

    function categoryImages(cats) {
        var candidates = cats.map(function (cat) {
            var backdrops = [];
            var others = [];
            var seen = new Set();
            cat.items.forEach(function (item) {
                var img = (cat.portrait && posterImage(item, 600)) || landscapeImage(item, 600);
                if (!img || seen.has(img)) return;
                seen.add(img);
                (item.BackdropImageTags && item.BackdropImageTags.length ? backdrops : others).push(img);
            });
            return shuffle(backdrops).concat(shuffle(others));
        });
        var owners = new Map();
        var images = cats.map(function () { return null; });

        function assign(index, visited) {
            return candidates[index].some(function (img) {
                if (visited.has(img)) return false;
                visited.add(img);
                // Move an earlier card to an alternative so scarce images stay usable.
                if (!owners.has(img) || assign(owners.get(img), visited)) {
                    owners.set(img, index);
                    images[index] = img;
                    return true;
                }
                return false;
            });
        }

        cats.forEach(function (cat, index) { assign(index, new Set()); });
        var usage = new Map();
        images.forEach(function (img) { if (img) usage.set(img, 1); });
        images.forEach(function (img, index) {
            if (img || !candidates[index].length) return;
            var pick = candidates[index].reduce(function (best, candidate) {
                return (usage.get(candidate) || 0) < (usage.get(best) || 0) ? candidate : best;
            });
            images[index] = pick;
            usage.set(pick, (usage.get(pick) || 0) + 1);
        });
        return images;
    }

    function year(i) {
        if (i.ProductionYear) return i.ProductionYear;
        if (i.PremiereDate) return new Date(i.PremiereDate).getFullYear();
        return null;
    }

    function byRatingDesc(a, b) { return (b.CommunityRating || 0) - (a.CommunityRating || 0); }
    function byDateDesc(a, b) {
        return (b.PremiereDate ? Date.parse(b.PremiereDate) : (year(b) || 0) * 3e10) -
            (a.PremiereDate ? Date.parse(a.PremiereDate) : (year(a) || 0) * 3e10);
    }

    // ---- Category builders: each returns [{ name, items }] ----

    function genreCategories(items) {
        var map = {};
        var combineGroups = config.CombineSimilarGenres ? [
            { parent: 'Action', sources: ['Action', 'Action & Adventure', 'Adventure'] },
            { parent: 'Science Fiction', sources: ['Science Fiction', 'Science-Fiction', 'Sci-Fi & Fantasy', 'Sci Fi'] },
            { parent: 'War', sources: ['War', 'War & Politics'] }
        ] : [];
        function combinedGenre(name) {
            var lower = name.toLowerCase();
            for (var i = 0; i < combineGroups.length; i++) {
                var group = combineGroups[i];
                if (group.sources.some(function (source) { return source.toLowerCase() === lower; })) return group.parent;
            }
            return name;
        }
        items.forEach(function (i) {
            (i.Genres || []).filter(function (g, n, a) { return a.indexOf(g) === n; })
                .forEach(function (g) {
                    var name = combinedGenre(g);
                    var list = map[name] = map[name] || [];
                    if (list.indexOf(i) < 0) list.push(i);
                });
        });
        var hidden = (config.HiddenGenres || '').toLowerCase().split('|').filter(Boolean);
        var names = Object.keys(map)
            .filter(function (g) { return hidden.indexOf(g.toLowerCase()) < 0; })
            .sort(function (a, b) { return map[b].length - map[a].length || a.localeCompare(b); });
        if (config.RandomizeGenres) names = shuffle(names);
        return names.map(function (g) { return { name: g, items: map[g].sort(byRatingDesc) }; });
    }

    function ratingCategories(items) {
        var rated = items.filter(function (i) { return i.CommunityRating; }).sort(byRatingDesc);
        var cats = [{ name: 'Top 50', items: rated.slice(0, 50) }];
        cats.push({ name: '8 - 10 Stars', items: rated.filter(function (i) { return i.CommunityRating >= 8; }) });
        for (var s = 7; s >= 4; s--) {
            (function (s) {
                cats.push({
                    name: s + ' Stars',
                    items: rated.filter(function (i) { return i.CommunityRating >= s && i.CommunityRating < s + 1; })
                });
            })(s);
        }
        cats.push({ name: '1 - 3 Stars', items: rated.filter(function (i) { return i.CommunityRating < 4; }) });
        return cats;
    }

    function releaseCategories(items) {
        var dated = items.filter(function (i) { return year(i); }).sort(byDateDesc);
        var cats = [{ name: 'Latest', items: dated.slice(0, 50) }];
        if (!dated.length) return cats;
        var oldest = Math.floor(Math.min.apply(null, dated.map(year)) / 10) * 10;
        var current = Math.floor(new Date().getFullYear() / 10) * 10;
        for (var d = current; d >= oldest; d -= 10) {
            (function (d) {
                cats.push({ name: d + "'s", items: dated.filter(function (i) { var y = year(i); return y >= d && y < d + 10; }) });
            })(d);
        }
        return cats;
    }

    function collectionCategories(items) {
        var collections = config.RandomizeCollections ? shuffle(items) : items;
        return collections.map(function (item) {
            return {
                name: item.Name,
                portrait: true,
                items: [item],
                href: '#/details?id=' + encodeURIComponent(item.Id) + '&serverId=' + encodeURIComponent(api().serverId()),
                subtitle: item.ChildCount == null ? 'Collection' : item.ChildCount + ' titles'
            };
        });
    }

    // ---- Rendering (matches Jellyfin's native overflow card markup) ----

    function cardHtml(cat, idx, img, portrait, hideCounts) {
        var style = img ? ' style="background-image:url(\'' + img + '\');"' : '';
        var tag = cat.href ? 'a' : 'button';
        var action = cat.href ? ' href="' + esc(cat.href) + '"' : ' type="button"';
        var subtitle = cat.subtitle == null ? cat.items.length + ' titles' : cat.subtitle;
        var primaryText = portrait ? cat.name : subtitle;
        var showSubtitle = !hideCounts || (portrait && cat.items[0].ChildCount == null);
        return '<div class="card ' + (portrait ? 'overflowPortraitCard' : 'overflowBackdropCard') + ' card-hoverable" data-hf-index="' + idx + '">' +
            '<div class="cardBox cardBox-bottompadded">' +
            '<div class="cardScalable">' +
            '<div class="cardPadder ' + (portrait ? 'cardPadder-portrait' : 'cardPadder-overflowBackdrop') + '"></div>' +
            '<' + tag + action + ' class="cardImageContainer coveredImage cardContent itemAction hf-card"' + style + '>' +
            (img ? '' : '<span class="cardImageIcon material-icons folder" aria-hidden="true"></span>') +
            (portrait ? '' : '<div class="hf-label">' + esc(cat.name) + '</div>') +
            '</' + tag + '>' +
            '<div class="cardOverlayContainer"' + (cat.href ? ' style="pointer-events:none;"' : '') + '></div>' +
            '</div>' +
            (portrait || showSubtitle ? '<div class="cardText cardTextCentered cardText-first' + (portrait ? ' hf-collection-name' : '') + '"><bdi>' + esc(primaryText) + '</bdi></div>' : '') +
            (portrait && showSubtitle ? '<div class="cardText cardTextCentered cardText-secondary"><bdi>' + esc(subtitle) + '</bdi></div>' : '') +
            '</div></div>';
    }

    function rowElement(key, title, cats, images) {
        images = images || categoryImages(cats);
        var hideCounts = config && config.HideTitleCounts;
        if (config && key === 'genres') hideCounts = config.HideGenreTitleCounts != null ? config.HideGenreTitleCounts : hideCounts;
        if (config && key === 'ratings') hideCounts = config.HideRatingTitleCounts != null ? config.HideRatingTitleCounts : hideCounts;
        if (config && key === 'release') hideCounts = config.HideReleaseTitleCounts != null ? config.HideReleaseTitleCounts : hideCounts;
        if (config && key === 'collections') hideCounts = config.HideCollectionTitleCounts != null ? config.HideCollectionTitleCounts : hideCounts;
        var maxCollections = config && config.MaxCollections;
        var maxGenres = config && config.MaxGenres;
        var visibleCats = key === 'collections' && Number.isInteger(maxCollections) && maxCollections > 0 ?
            cats.slice(0, maxCollections) :
            key === 'genres' && Number.isInteger(maxGenres) && maxGenres > 0 ?
                cats.slice(0, maxGenres) : cats;
        var section = document.createElement('div');
        section.className = 'verticalSection hf-section';
        section.setAttribute(ROW_ATTR, key);
        section.innerHTML =
            '<div class="sectionTitleContainer sectionTitleContainer-cards padded-left">' +
            (key === 'collections' || key === 'genres' ?
                '<button type="button" is="emby-button" class="button-flat button-flat-mini sectionTitleTextButton hf-view-all" title="View all ' + (key === 'genres' ? 'genres' : 'collections') + '" aria-label="View all ' + (key === 'genres' ? 'genres' : 'collections') + '">' +
                '<h2 class="sectionTitle sectionTitle-cards">' + esc(title) + '</h2>' +
                '<span class="material-icons chevron_right" aria-hidden="true"></span></button>' :
                '<h2 class="sectionTitle sectionTitle-cards">' + esc(title) + '</h2>') +
            '</div>' +
            '<div is="emby-scroller" class="padded-top-focusscale padded-bottom-focusscale" data-centerfocus="true">' +
            '<div is="emby-itemscontainer" class="itemsContainer scrollSlider focuscontainer-x">' +
            visibleCats.map(function (cat, idx) { return cardHtml(cat, idx, images[idx], key === 'collections', hideCounts); }).join('') +
            '</div></div>';
        section.addEventListener('click', function (e) {
            if (key === 'collections' || key === 'genres') {
                if (e.target.closest('.hf-view-all')) {
                    e.preventDefault();
                    e.stopPropagation();
                    openCategoryGrid(title, cats, images, hideCounts, key === 'collections');
                    return;
                }
            }
            if (key === 'collections') return;
            var card = e.target.closest('[data-hf-index]');
            if (!card) return;
            e.preventDefault();
            e.stopPropagation();
            var cat = cats[parseInt(card.getAttribute('data-hf-index'), 10)];
            openCategory(title + ': ' + cat.name, cat.items);
        }, true);
        requestAnimationFrame(function () { addScrollButtons(section); });
        return section;
    }

    function openCategoryGrid(title, categories, images, hideCounts, portrait) {
        var overlay = document.createElement('div');
        overlay.className = 'hf-overlay';
        overlay.innerHTML =
            '<div class="hf-header"><button is="paper-icon-button-light" class="hf-close paper-icon-button-light" title="Close">' +
            '<span class="material-icons arrow_back" aria-hidden="true"></span></button>' +
            '<h2 class="sectionTitle">' + esc(title) + '</h2></div>' +
            '<div is="emby-itemscontainer" class="hf-grid itemsContainer vertical-wrap padded-left padded-right">' +
            categories.map(function (category, index) {
                return cardHtml(category, index, images[index], portrait, hideCounts);
            }).join('') +
            '</div>';
        function close() { overlay.remove(); window.removeEventListener('hashchange', close); }
        overlay.querySelector('.hf-close').addEventListener('click', close);
        overlay.querySelector('.hf-grid').addEventListener('click', function (e) {
            var card = e.target.closest('[data-hf-index]');
            if (!portrait && card) {
                e.preventDefault();
                e.stopPropagation();
                var index = parseInt(card.getAttribute('data-hf-index'), 10);
                var category = categories[index];
                if (category) openCategory(title + ': ' + category.name, category.items);
                return;
            }
            if (e.target.closest('a')) setTimeout(close, 0);
        }, true);
        window.addEventListener('hashchange', close);
        document.body.appendChild(overlay);
        if (window.CustomElements && window.CustomElements.upgradeSubtree) window.CustomElements.upgradeSubtree(overlay);
    }

    // Mirror Jellyfin's emby-scrollbuttons (chevrons beside the row title) unless the
    // native scroller already created them.
    function addScrollButtons(section) {
        if (section.querySelector('.emby-scrollbuttons')) return;
        var scroller = section.querySelector('[is="emby-scroller"]');
        var slider = section.querySelector('.scrollSlider');
        if (!scroller || !slider) return;
        function scrollable(el) {
            var o = getComputedStyle(el).overflowX;
            return o === 'auto' || o === 'scroll' || o === 'hidden';
        }
        function target() {
            if (scrollable(scroller)) return scroller;
            if (scrollable(slider)) return slider;
            scroller.classList.add('hf-scroll');
            return scroller;
        }
        var wrap = document.createElement('div');
        wrap.className = 'emby-scrollbuttons padded-right hf-scrollbuttons';
        wrap.innerHTML = ['left', 'right'].map(function (dir) {
            return '<button type="button" is="paper-icon-button-light" data-ripple="false" data-direction="' + dir + '"' +
                ' title="' + (dir === 'left' ? 'Previous' : 'Next') + '" class="emby-scrollbuttons-button paper-icon-button-light">' +
                '<span class="material-icons chevron_' + dir + '" aria-hidden="true"></span></button>';
        }).join('');
        section.querySelector('.sectionTitleContainer').appendChild(wrap);
        var prev = wrap.children[0], next = wrap.children[1];
        function update() {
            var t = target();
            var max = t.scrollWidth - t.clientWidth;
            prev.disabled = t.scrollLeft <= 1;
            next.disabled = t.scrollLeft >= max - 1;
            wrap.style.visibility = max > 1 ? '' : 'hidden';
        }
        wrap.addEventListener('click', function (e) {
            var btn = e.target.closest('button');
            if (!btn) return;
            var t = target();
            var step = Math.max(t.clientWidth * 0.9, 200);
            t.scrollBy({ left: btn.getAttribute('data-direction') === 'left' ? -step : step, behavior: 'smooth' });
        });
        scroller.addEventListener('scroll', update, { passive: true, capture: true });
        window.addEventListener('resize', update);
        setTimeout(update, 50);
    }

    function syncUserData(btn, item, card) {
        item.UserData = item.UserData || {};
        if (btn.hasAttribute('data-played')) {
            item.UserData.Played = btn.getAttribute('data-played') === 'true';
            var ind = card.querySelector('.cardIndicators');
            if (item.UserData.Played && !ind) {
                card.querySelector('.cardContent').insertAdjacentHTML('beforeend',
                    '<div class="cardIndicators"><div class="playedIndicator indicator"><span class="material-icons indicatorIcon check" aria-hidden="true"></span></div></div>');
            } else if (!item.UserData.Played && ind) {
                ind.remove();
            }
        }
        if (btn.hasAttribute('data-isfavorite')) item.UserData.IsFavorite = btn.getAttribute('data-isfavorite') === 'true';
    }

    function fallbackAction(btn, item) {
        var c = api();
        var uid = c.getCurrentUserId();
        if (btn.hasAttribute('data-played')) {
            var played = btn.getAttribute('data-played') !== 'true';
            btn.setAttribute('data-played', String(played));
            btn.classList.toggle('playstatebutton-played', played);
            (played ? c.markPlayed(uid, item.Id, new Date()) : c.markUnplayed(uid, item.Id));
        } else if (btn.hasAttribute('data-isfavorite')) {
            var fav = btn.getAttribute('data-isfavorite') !== 'true';
            btn.setAttribute('data-isfavorite', String(fav));
            btn.classList.toggle('ratingbutton-withrating', fav);
            c.updateFavoriteStatus(uid, item.Id, fav);
        }
    }

    function openCategory(title, items) {
        var c = api();
        var serverId = c.serverId();
        var overlay = document.createElement('div');
        overlay.className = 'hf-overlay';
        overlay.innerHTML =
            '<div class="hf-header"><button is="paper-icon-button-light" class="hf-close paper-icon-button-light" title="Close">' +
            '<span class="material-icons arrow_back" aria-hidden="true"></span></button>' +
            '<h2 class="sectionTitle">' + esc(title) + '</h2></div>' +
            '<div is="emby-itemscontainer" class="hf-grid itemsContainer vertical-wrap padded-left padded-right">' +
            items.map(function (i) {
                var img = posterImage(i, 400);
                var itemYear = year(i);
                var rating = i.CommunityRating ? '\u2605 ' + i.CommunityRating.toFixed(1) : '';
                var sub = (itemYear ? '<span' + (i.Type === 'Movie' ? ' class="hf-movie-year"' : '') + '>' +
                    esc(itemYear) + (rating ? ' \u2022 ' : '') + '</span>' : '') + esc(rating);
                var ud = i.UserData || {};
                var href = '#/details?id=' + i.Id + '&serverId=' + serverId;
                var positionTicks = ud.PlaybackPositionTicks ? ' data-positionticks="' + ud.PlaybackPositionTicks + '"' : '';
                var played = ud.Played ? ' playstatebutton-played' : '';
                var fav = ud.IsFavorite ? ' ratingbutton-withrating' : '';
                return '<div class="card portraitCard card-hoverable card-withuserdata" data-hf-item="' + i.Id + '" data-id="' + i.Id + '"' +
                    ' data-serverid="' + serverId + '" data-type="' + i.Type + '" data-mediatype="Video" data-isfolder="' + (i.Type === 'Series') + '"' + positionTicks + ' data-action="link">' +
                    '<div class="cardBox cardBox-bottompadded"><div class="cardScalable">' +
                    '<div class="cardPadder cardPadder-portrait"></div>' +
                    '<a class="cardImageContainer coveredImage cardContent itemAction" data-action="link" href="' + href + '"' +
                    (img ? ' style="background-image:url(\'' + img + '\');"' : '') + '>' +
                    (img ? '' : '<span class="cardImageIcon material-icons movie" aria-hidden="true"></span>') +
                    (ud.Played ? '<div class="cardIndicators"><div class="playedIndicator indicator"><span class="material-icons indicatorIcon check" aria-hidden="true"></span></div></div>' : '') +
                    '</a>' +
                    '<div class="cardOverlayContainer itemAction" data-action="link">' +
                    '<a class="cardImageContainer" href="' + href + '"></a>' +
                    '<button is="paper-icon-button-light" type="button" class="cardOverlayButton cardOverlayButton-hover itemAction paper-icon-button-light cardOverlayFab-primary" data-action="resume" title="Play">' +
                    '<span class="material-icons cardOverlayButton-icon play_arrow" aria-hidden="true"></span></button>' +
                    '<div class="cardOverlayButton-br flex">' +
                    '<button is="paper-icon-button-light" type="button" class="cardOverlayButton cardOverlayButton-hover paper-icon-button-light' + played + '" data-played="' + !!ud.Played + '" title="Mark played">' +
                    '<span class="material-icons cardOverlayButton-icon check" aria-hidden="true"></span></button>' +
                    '<button is="paper-icon-button-light" type="button" class="cardOverlayButton cardOverlayButton-hover paper-icon-button-light' + fav + '" data-isfavorite="' + !!ud.IsFavorite + '" title="Favorite">' +
                    '<span class="material-icons cardOverlayButton-icon favorite" aria-hidden="true"></span></button>' +
                    '<button is="paper-icon-button-light" type="button" class="cardOverlayButton cardOverlayButton-hover itemAction paper-icon-button-light" data-action="menu" title="More">' +
                    '<span class="material-icons cardOverlayButton-icon more_vert" aria-hidden="true"></span></button>' +
                    '</div></div>' +
                    '</div><div class="cardText cardTextCentered cardText-first"><bdi>' + esc(i.Name) + '</bdi></div>' +
                    '<div class="cardText cardTextCentered cardText-secondary"><bdi>' + sub + '</bdi></div>' +
                    '</div></div>';
            }).join('') +
            '</div>';
        function close() { overlay.remove(); window.removeEventListener('hashchange', close); }
        overlay.querySelector('.hf-close').addEventListener('click', close);
        var grid = overlay.querySelector('.hf-grid');
        var byId = {};
        items.forEach(function (i) { byId[i.Id] = i; });
        grid.addEventListener('click', function (e) {
            var card = e.target.closest('[data-hf-item]');
            var item = card && byId[card.getAttribute('data-hf-item')];
            var btn = e.target.closest('button');
            if (item && btn) {
                // Let Jellyfin handle playback before removing the overlay covering its player.
                var action = btn.getAttribute('data-action');
                if (action === 'resume' || action === 'play') setTimeout(close, 0);
                if (!btn.hasAttribute('data-played') && !btn.hasAttribute('data-isfavorite')) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                fallbackAction(btn, item);
                syncUserData(btn, item, card);
                return;
            }
            if (e.target.closest('a')) setTimeout(close, 0);
        }, true);
        window.addEventListener('hashchange', close);
        document.body.appendChild(overlay);
        if (window.CustomElements && window.CustomElements.upgradeSubtree) window.CustomElements.upgradeSubtree(overlay);
    }

    function injectStyles() {
        if (document.getElementById('hf-styles')) return;
        var s = document.createElement('style');
        s.id = 'hf-styles';
        s.textContent =
            '.hf-card{border:0;padding:0;cursor:pointer;width:100%;}' +
            '.hf-collection-name{white-space:normal;overflow-wrap:normal;word-break:normal;overflow:visible;text-overflow:clip;}' +
            '.hf-card .hf-label{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;' +
            'background:linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.55));color:#fff;font-size:clamp(1em,1.6vw,1.6em);font-weight:600;overflow-wrap:anywhere;line-height:1.15;' +
            'text-shadow:0 2px 6px rgba(0,0,0,.8);text-align:center;padding:0 .5em;}' +
            '.hf-overlay{position:fixed;inset:0;z-index:10000;overflow-y:auto;background:var(--theme-body-background,#101010);' +
            'background-color:#101010;padding-bottom:2em;}' +
            '.hf-header{display:flex;align-items:center;gap:.5em;padding:max(1em,env(safe-area-inset-top)) 3.3% 1em;position:sticky;top:0;z-index:1;background:inherit;}' +
            '.hf-header h2{margin:0;}' +
            '.hf-grid{display:flex;flex-wrap:wrap;}' +
            '.hf-grid .playstatebutton-played .cardOverlayButton-icon{color:#00a4dc;}' +
            '.hf-grid .ratingbutton-withrating .cardOverlayButton-icon{color:#c33;}' +
            '.hf-section .sectionTitleContainer{display:flex;align-items:center;}' +
            '.hf-scrollbuttons{margin-left:auto;display:flex;}' +
            '.hf-scroll{overflow-x:auto;scrollbar-width:none;}.hf-scroll::-webkit-scrollbar{display:none;}' +
            '.layout-tv .hf-scrollbuttons,.layout-mobile .hf-scrollbuttons{display:none;}';
        document.head.appendChild(s);
    }

    // ---- Home page injection & placement ----

    var positionTitles = {
        'after-my-media': { keys: ['HeaderMyMedia', 'HeaderMyMediaSmall'], fallbacks: ['My Media'] },
        'after-continue-watching': { keys: ['HeaderContinueWatching'], fallbacks: ['Continue Watching'] },
        'after-latest-media': {
            keys: ['HeaderLatestMovies', 'HeaderLatestEpisodes', 'HeaderLatestMedia', 'HeaderLatest'],
            prefixKeys: ['LatestFromLibrary'],
            fallbacks: ['Latest Movies', 'Latest TV Shows', 'Latest Episodes', 'Latest Media'],
            prefixFallbacks: ['Latest from']
        },
        'after-next-up': { keys: ['NextUp', 'HeaderNextUp'], fallbacks: ['Next Up'] },
        'after-continue-listening': { keys: ['HeaderContinueListening'], fallbacks: ['Continue Listening'] },
        'after-continue-reading': { keys: ['HeaderContinueReading'], fallbacks: ['Continue Reading'] },
        'after-live-tv': { keys: ['LiveTV', 'HeaderLiveTV'], fallbacks: ['Live TV'] },
        'after-active-recordings': { keys: ['HeaderActiveRecordings'], fallbacks: ['Active Recordings'] }
    };

    function translated(keys, arg) {
        return (keys || []).map(function (k) {
            var t = window.Globalize && window.Globalize.translate ? window.Globalize.translate(k, arg) : null;
            return t && t !== k ? t : null;
        }).filter(Boolean);
    }

    var myMediaTweaksEnabled = false;

    function markMyMediaSections(sections) {
        if (!sections || !myMediaTweaksEnabled) return;
        var titles = translated(positionTitles['after-my-media'].keys)
            .concat(positionTitles['after-my-media'].fallbacks)
            .map(function (title) { return title.trim().toLowerCase(); });
        Array.prototype.forEach.call(sections.children, function (section) {
            var title = section.querySelector('.sectionTitle');
            var matches = !section.hasAttribute(ROW_ATTR) && (
                section.querySelector('.homeLibraryButtonContainer, .card[data-type="CollectionFolder"], .card[data-type="UserView"]') ||
                (title && titles.indexOf(title.textContent.trim().toLowerCase()) >= 0));
            if (matches && !section.classList.contains('hf-my-media')) section.classList.add('hf-my-media');
            if (!matches && section.classList.contains('hf-my-media')) section.classList.remove('hf-my-media');
        });
    }

    // Returns the native section the row should follow; the last HomeFusion row already
    // placed after the same anchor is used so rows sharing a position keep their order.
    function findPositionTarget(sections, position) {
        var native = Array.prototype.filter.call(sections.children, function (c) { return !c.hasAttribute(ROW_ATTR); });
        var configured = positionTitles[position];
        if (!configured) return null;
        if (position === 'after-my-media') {
            var lib = native.find(function (c) { return c.querySelector('.homeLibraryButtonContainer'); });
            if (lib) return lib;
        }
        var titles = translated(configured.keys).concat(configured.fallbacks)
            .map(function (t) { return t.trim().toLowerCase(); });
        var prefixes = translated(configured.prefixKeys, '').concat(configured.prefixFallbacks || [])
            .map(function (t) { return t.trim().toLowerCase(); });
        return native.find(function (c) {
            var el = c.querySelector('.sectionTitle');
            var t = el ? el.textContent.trim().toLowerCase() : '';
            return t && (titles.indexOf(t) >= 0 || prefixes.some(function (p) { return t.indexOf(p) === 0; }));
        }) || null;
    }

    function placeRow(row, sections, position) {
        if (position === 'top') {
            var firstNative = Array.prototype.find.call(sections.children, function (c) { return !c.hasAttribute(ROW_ATTR) || c.getAttribute('data-hf-pos') !== 'top'; });
            sections.insertBefore(row, firstNative || null);
            return;
        }
        var target = position === 'bottom' ? null : findPositionTarget(sections, position);
        if (!target) { sections.appendChild(row); return; }
        var after = target;
        while (after.nextElementSibling && after.nextElementSibling.getAttribute('data-hf-pos') === position) {
            after = after.nextElementSibling;
        }
        after.insertAdjacentElement('afterend', row);
    }

    var building = false;
    var loadingConfig = false;

    function findSections() {
        var home = document.querySelector('#indexPage:not(.hide) #homeTab:not(.hide)') ||
            document.querySelector('.homePage:not(.hide)');
        return home ? home.querySelector('.sections, .homeSectionsContainer') : null;
    }

    var builders = {
        genres: { title: 'Genres', build: genreCategories },
        ratings: { title: 'Ratings', build: ratingCategories },
        release: { title: 'Release Date', build: releaseCategories },
        collections: { title: 'Collections', build: collectionCategories }
    };

    var TWEAK_CSS = {
        HideSyncPlay: 'button[title*="SyncPlay" i],button[aria-label*="SyncPlay" i],a[title*="SyncPlay" i],a[aria-label*="SyncPlay" i],.headerSyncButton{display:none !important;}',
        HideCast: 'button[title*="Play On" i],button[aria-label*="Play On" i],button[title*="Cast" i],button[aria-label*="Cast" i],a[title*="Play On" i],a[aria-label*="Play On" i],a[title*="Cast" i],a[aria-label*="Cast" i],.headerCastButton{display:none !important;}',
        RoundedPosters: '.cardBox,.cardScalable,.cardImageContainer,.cardImage,.cardPadder,.cardOverlayContainer,.cardHoverMenu{border-radius:12px !important;}' +
            '.cardScalable,.cardImageContainer{overflow:hidden !important;}',
        HideMyMediaTitle: '.hf-my-media > .sectionTitle,.hf-my-media > .verticalSection > .sectionTitle{visibility:hidden !important;}',
        HideCardSecondaryText: '.hf-native-movie-year,.hf-movie-year{display:none !important;}',
        HideMyMediaCardText: '.hf-my-media .cardText{visibility:hidden !important;}'
    };

    var hideMovieYears = false;

    function markMovieYears() {
        if (!hideMovieYears) return;
        document.querySelectorAll('.card[data-type="Movie"] .cardText.cardText-secondary').forEach(function (text) {
            var isYear = /^\p{Decimal_Number}{4}$/u.test(text.textContent.trim());
            if (isYear && !text.classList.contains('hf-native-movie-year')) text.classList.add('hf-native-movie-year');
            if (!isYear && text.classList.contains('hf-native-movie-year')) text.classList.remove('hf-native-movie-year');
        });
    }

    function applyTweaks() {
        if (document.getElementById('hf-tweaks')) return;
        var s = document.createElement('style');
        s.id = 'hf-tweaks';
        document.head.appendChild(s);
        loadConfig().then(function (cfg) {
            myMediaTweaksEnabled = cfg.HideMyMediaTitle || cfg.HideMyMediaCardText;
            hideMovieYears = cfg.HideCardSecondaryText;
            s.textContent = Object.keys(TWEAK_CSS).filter(function (k) { return cfg[k]; })
                .map(function (k) { return TWEAK_CSS[k]; }).join('\n');
            markMyMediaSections(findSections());
            markMovieYears();
        }, function () { s.remove(); });
    }

    function tryInject() {
        var c = api();
        if (building || loadingConfig || !c || !c.getCurrentUserId || !c.getCurrentUserId() || !c.accessToken || !c.accessToken()) return;
        loadingConfig = true;
        loadConfig().then(function (cfg) {
            loadingConfig = false;
            if (!cfg.Enabled) {
                document.querySelectorAll('[' + ROW_ATTR + ']').forEach(function (row) { row.remove(); });
                var style = document.getElementById('hf-tweaks');
                if (style) style.remove();
                var injected = document.getElementById('hf-styles');
                if (injected) injected.remove();
                return;
            }
            applyTweaks();
            markMovieYears();
            injectConfiguredRows();
        }, function () { loadingConfig = false; });
    }

    function injectConfiguredRows() {
        var c = api();
        var sections = findSections();
        markMyMediaSections(sections);
        if (!sections || sections.querySelector('[' + ROW_ATTR + ']')) return;
        // Wait until Jellyfin has rendered its own sections so positions can be resolved.
        if (!sections.querySelector('.verticalSection, .homeLibraryButtonContainer')) return;

        building = true;
        injectStyles();
        loadConfig().then(function () {
            if (!config.Enabled) {
                document.querySelectorAll('[' + ROW_ATTR + ']').forEach(function (row) { row.remove(); });
                building = false;
                return Promise.resolve([[], []]);
            }
            var enabled = config.Rows.filter(function (r) { return r.Enabled && builders[r.Key]; });
            var itemKeys = enabled.map(function (r) { return r.Key; }).filter(function (key) { return key !== 'collections'; });
            var uniqueKeys = itemKeys.filter(function (key, index) { return itemKeys.indexOf(key) === index; });
            var loadsByFilter = {};
            var itemLoads = uniqueKeys.map(function (key) {
                var prefix = key === 'genres' ? 'Genre' : key === 'ratings' ? 'Rating' : 'Release';
                var movies = !!config[prefix + 'IncludeMovies'];
                var series = !!config[prefix + 'IncludeSeries'];
                var filter = movies + ',' + series;
                if (!loadsByFilter[filter]) loadsByFilter[filter] = loadItems(movies, series);
                return loadsByFilter[filter];
            });
            return Promise.all([Promise.all(itemLoads).then(function (sets) {
                var map = {};
                uniqueKeys.forEach(function (key, index) { map[key] = sets[index]; });
                return map;
            }), loadCollections()]);
        }).then(function (results) {
            var itemsByKey = results[0], collections = results[1];
            if (sections.querySelector('[' + ROW_ATTR + ']')) return;
            var rows = [];
            config.Rows.forEach(function (r) {
                var b = builders[r.Key];
                if (!r.Enabled || !b) return;
                var source = r.Key === 'collections' ? collections : (itemsByKey[r.Key] || []);
                var cats = b.build(source).filter(function (cat) { return cat.items.length; });
                if (!cats.length) return;
                rows.push({ key: r.Key, title: b.title, cats: cats, position: r.Position || 'bottom' });
            });
            // Allocate together so overlapping categories in different rows can trade images.
            var cats = [];
            rows.forEach(function (r) { cats = cats.concat(r.cats); });
            var images = categoryImages(cats);
            var offset = 0;
            rows.forEach(function (r) {
                var row = rowElement(r.key, r.title, r.cats, images.slice(offset, offset + r.cats.length));
                offset += r.cats.length;
                row.setAttribute('data-hf-pos', r.position);
                placeRow(row, sections, r.position);
                if (window.CustomElements && window.CustomElements.upgradeSubtree) window.CustomElements.upgradeSubtree(row);
            });
        }).catch(function (err) {
            console.warn('HomeFusion: unable to build rows.', err);
        }).then(function () { building = false; });
    }

    new MutationObserver(function () { tryInject(); })
        .observe(document.documentElement, { childList: true, characterData: true, subtree: true });
    document.addEventListener('viewshow', tryInject);
})();
