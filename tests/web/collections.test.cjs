const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const source = readFileSync('Jellyfin.Plugin.HomeFusion/Web/homefusion.js', 'utf8');
const controller = readFileSync('Jellyfin.Plugin.HomeFusion/Api/HomeFusionController.cs', 'utf8');
const configuredRowOrder = [...controller.matchAll(/new \{ Key = "([^"]+)", Enabled = c\.\w+, Position = c\.\w+ \}/g)]
    .map(match => match[1]);

function setup({ enabled = true, randomize = false, collections = [], items = [], position = 'bottom', otherRows = [], filterItems = false, configRequest, itemRequest } = {}) {
    const calls = [];
    const rows = [];
    const overlays = [];
    const errors = [];
    const timers = [];
    const windowListeners = new Map();
    const configuredRows = [{ Key: 'collections', Enabled: enabled, Position: position }, ...otherRows];
    const cfg = {
        Enabled: true,
        Rows: configuredRowOrder.map(key => configuredRows.find(row => row.Key === key)).filter(Boolean),
        RandomizeCollections: randomize
    };
    const sections = {
        children: [],
        querySelector: selector => selector === '[data-homefusion]' ? rows[0] : {},
        appendChild: row => rows.push(row),
        insertBefore: row => rows.unshift(row)
    };
    const context = vm.createContext({
        window: {
            addEventListener(event, listener) { windowListeners.set(event, listener); },
            removeEventListener(event, listener) {
                if (windowListeners.get(event) === listener) windowListeners.delete(event);
            },
            ApiClient: {
                getCurrentUserId: () => 'user',
                accessToken: () => 'token',
                serverId: () => 'server',
                getUrl: path => path,
                ajax: () => configRequest(cfg),
                getItems: async (user, options) => {
                    calls.push({ user, options });
                    if (itemRequest) return itemRequest();
                    return { Items: options.IncludeItemTypes === 'BoxSet' ? collections : filterItems ?
                        items.filter(item => options.IncludeItemTypes.split(',').includes(item.Type)) : items };
                },
                getScaledImageUrl: (id, options) => `${id}/${options.type}`
            }
        },
        document: {
            body: { appendChild: element => overlays.push(element) },
            querySelectorAll: () => [],
            getElementById: () => null,
            createElement: () => ({
                attributes: {},
                listeners: {},
                removed: false,
                remove() { this.removed = true; },
                setAttribute(key, value) { this.attributes[key] = value; },
                addEventListener(key, listener) { this.listeners[key] = listener; },
                querySelector(selector) {
                    if (selector === '.hf-close') return { addEventListener() {} };
                    if (selector === '.hf-grid') return { addEventListener: (key, listener) => { this.gridListener = listener; } };
                    return null;
                }
            })
        },
        console: { warn: (...args) => errors.push(args) },
        setTimeout(callback) { timers.push(callback); },
        requestAnimationFrame() {},
        Math: Object.assign(Object.create(Math), { random: () => 0 })
    });
    context.testConfig = configRequest ? null : cfg;
    context.testSections = sections;
    vm.runInContext(source.slice(0, source.indexOf('    new MutationObserver')) + `
        config = testConfig;
        findSections = function () { return testSections; };
        applyTweaks = function () {};
        injectStyles = function () {};
        globalThis.client = { loadItems, loadCollections, collectionCategories, genreCategories, rowElement, openCategory, openCategoryGrid, tryInject, placeRow };
    })();`, context);
    return { client: context.client, api: context.window.ApiClient, calls, rows, overlays, errors, cfg, timers, windowListeners };
}

const collections = [
    { Id: 'alpha', Name: 'Alpha & friends', ChildCount: 3, BackdropImageTags: ['tag'] },
    { Id: 'beta', Name: 'Beta', ChildCount: 0, ImageTags: { Primary: 'tag' } },
    { Id: 'gamma', Name: 'Gamma' }
];

test('loads user-visible BoxSets by name independently of movie and series filters', async () => {
    const { client, calls } = setup({ collections });
    assert.deepEqual(await client.loadCollections(), collections);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].user, 'user');
    assert.equal(calls[0].options.IncludeItemTypes, 'BoxSet');
    assert.equal(calls[0].options.SortBy, 'SortName');
    assert.equal(calls[0].options.SortOrder, 'Ascending');
    assert.equal(calls[0].options.Recursive, true);
});

test('does not request collections when the row is disabled', async () => {
    const { client, calls } = setup({ enabled: false });
    assert.equal((await client.loadCollections()).length, 0);
    assert.equal(calls.length, 0);
});

test('preserves alphabetical API order by default and shuffles only when enabled', () => {
    for (const randomize of [false, true]) {
        const { client } = setup({ randomize });
        const cats = client.collectionCategories(collections);
        assert.deepEqual(Array.from(cats, cat => cat.name), randomize ?
            ['Beta', 'Gamma', 'Alpha & friends'] : ['Alpha & friends', 'Beta', 'Gamma']);
        assert.equal(collections[0].Id, 'alpha');
    }
});

test('collections heading button opens a grid containing all collection cards', () => {
    const { client, overlays } = setup();
    const cats = client.collectionCategories(collections);
    const row = client.rowElement('collections', 'Collections', cats);
    assert.match(row.innerHTML, /<button type="button" is="emby-button" class="button-flat button-flat-mini sectionTitleTextButton hf-view-all" title="View all collections" aria-label="View all collections">/);
    assert.match(row.innerHTML, /<h2 class="sectionTitle sectionTitle-cards">Collections<\/h2><span class="material-icons chevron_right"/);
    let prevented = false;
    let stopped = false;
    row.listeners.click({
        target: { closest: selector => selector === '.hf-view-all' ? {} : null },
        preventDefault() { prevented = true; },
        stopPropagation() { stopped = true; }
    });
    assert.equal(prevented, true);
    assert.equal(stopped, true);
    assert.match(overlays[0].innerHTML, /hf-header[\s\S]*Collections/);
    assert.match(overlays[0].innerHTML, /Alpha &amp; friends/);
    assert.match(overlays[0].innerHTML, /Beta/);
    assert.match(overlays[0].innerHTML, /Gamma/);
    assert.equal((overlays[0].innerHTML.match(/overflowPortraitCard/g) || []).length, collections.length);
});

test('genres heading button opens a grid containing all visible genre cards', () => {
    const { client, overlays } = setup();
    const cats = [
        { name: 'Action', items: [collections[0]] },
        { name: 'Sport', items: [collections[1]] },
        { name: 'Drama', items: [collections[2]] }
    ];
    const row = client.rowElement('genres', 'Genres', cats);
    assert.match(row.innerHTML, /<button type="button" is="emby-button" class="button-flat button-flat-mini sectionTitleTextButton hf-view-all" title="View all genres" aria-label="View all genres">/);
    assert.match(row.innerHTML, /<h2 class="sectionTitle sectionTitle-cards">Genres<\/h2><span class="material-icons chevron_right"/);
    row.listeners.click({
        target: { closest: selector => selector === '.hf-view-all' ? {} : null },
        preventDefault() {},
        stopPropagation() {}
    });
    assert.match(overlays[0].innerHTML, /hf-header[\s\S]*Genres/);
    assert.match(overlays[0].innerHTML, /Action/);
    assert.match(overlays[0].innerHTML, /Sport/);
    assert.match(overlays[0].innerHTML, /Drama/);
    assert.equal((overlays[0].innerHTML.match(/overflowBackdropCard/g) || []).length, cats.length);
});

test('limits only the home collections row, preserving order and all cards in View all', () => {
    for (const randomize of [false, true]) {
        for (const limit of [undefined, 0, 1, 2, 3, 10]) {
            const { client, cfg, overlays } = setup({ randomize });
            cfg.MaxCollections = limit;
            const cats = client.collectionCategories(collections);
            const row = client.rowElement('collections', 'Collections', cats);
            const expected = limit > 0 ? Math.min(limit, cats.length) : cats.length;
            assert.equal((row.innerHTML.match(/overflowPortraitCard/g) || []).length, expected);
            cats.forEach((cat, index) => {
                const name = cat.name.replace('&', '&amp;');
                assert.equal(row.innerHTML.includes('<bdi>' + name + '</bdi>'), index < expected);
            });
            row.listeners.click({
                target: { closest: selector => selector === '.hf-view-all' ? {} : null },
                preventDefault() {}, stopPropagation() {}
            });
            assert.equal((overlays[0].innerHTML.match(/overflowPortraitCard/g) || []).length, cats.length);
            assert.match(overlays[0].innerHTML, /alpha\/Backdrop/);
            assert.match(overlays[0].innerHTML, /beta\/Primary/);
            assert.match(overlays[0].innerHTML, /Gamma/);
            const genreRow = client.rowElement('genres', 'Genres', cats);
            assert.equal((genreRow.innerHTML.match(/overflowBackdropCard/g) || []).length, cats.length);
        }
    }
});

test('configured collection limit is applied during home injection', async () => {
    const { client, cfg, rows, overlays, errors } = setup({ collections });
    cfg.MaxCollections = 1;
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(errors, []);
    assert.equal((rows[0].innerHTML.match(/overflowPortraitCard/g) || []).length, 1);
    rows[0].listeners.click({
        target: { closest: selector => selector === '.hf-view-all' ? {} : null },
        preventDefault() {}, stopPropagation() {}
    });
    assert.equal((overlays[0].innerHTML.match(/overflowPortraitCard/g) || []).length, collections.length);
});

test('only one injection runs while configuration and items are loading', async () => {
    let resolveConfig, resolveItems;
    let configCalls = 0;
    const configPromise = new Promise(resolve => { resolveConfig = resolve; });
    const itemPromise = new Promise(resolve => { resolveItems = resolve; });
    const { client, cfg, calls, rows, errors } = setup({
        configRequest: () => { configCalls++; return configPromise; },
        itemRequest: () => itemPromise
    });
    client.tryInject();
    client.tryInject();
    assert.equal(configCalls, 1);
    resolveConfig(cfg);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.length, 1);
    client.tryInject();
    assert.equal(configCalls, 1);
    assert.equal(calls.length, 1);
    resolveItems({ Items: collections });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(errors, []);
    assert.equal(rows.length, 1);
});

test('retries configuration after a failed request', async () => {
    let configCalls = 0;
    const { client, rows } = setup({
        collections,
        configRequest: cfg => ++configCalls === 1 ? Promise.reject(new Error('unavailable')) : Promise.resolve(cfg)
    });
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(configCalls, 2);
    assert.equal(rows.length, 1);
});

test('renders collection names below the artwork with child counts and native details links', () => {
    const { client } = setup();
    const row = client.rowElement('collections', 'Collections', client.collectionCategories(collections));
    assert.doesNotMatch(row.innerHTML, /class="hf-label"/);
    assert.match(row.innerHTML, /cardText-first hf-collection-name"><bdi>Alpha &amp; friends<\/bdi>/);
    assert.match(row.innerHTML, /cardText-secondary"><bdi>3 titles<\/bdi>/);
    assert.match(row.innerHTML, /cardText-first hf-collection-name"><bdi>Beta<\/bdi>/);
    assert.match(row.innerHTML, /cardText-secondary"><bdi>0 titles<\/bdi>/);
    assert.match(row.innerHTML, /<bdi>Collection<\/bdi>/);
    assert.match(row.innerHTML, /alpha\/Backdrop/);
    assert.match(row.innerHTML, /beta\/Primary/);
    assert.match(row.innerHTML, /card overflowPortraitCard card-hoverable/);
    assert.match(row.innerHTML, /cardPadder cardPadder-portrait/);
    assert.doesNotMatch(row.innerHTML, /overflowBackdropCard|cardPadder-overflowBackdrop/);
    assert.match(row.innerHTML, /cardImageIcon/);
    assert.match(row.innerHTML, /<a href="#\/details\?id=alpha&amp;serverId=server"/);
    assert.match(row.innerHTML, /class="cardOverlayContainer" style="pointer-events:none;"/);
    row.listeners.click({
        target: { closest() { return null; } },
        preventDefault() { assert.fail('Collection navigation must not be prevented'); },
        stopPropagation() { assert.fail('Collection navigation must not be stopped'); }
    });
});

test('collections prefer posters over backdrops while other rows stay landscape', () => {
    const { client } = setup();
    const item = { Id: 'poster', Name: 'Poster collection', BackdropImageTags: ['backdrop'], ImageTags: { Primary: 'primary' } };
    const row = client.rowElement('collections', 'Collections', client.collectionCategories([item]));
    assert.match(row.innerHTML, /poster\/Primary/);
    assert.doesNotMatch(row.innerHTML, /poster\/Backdrop/);
    for (const key of ['genres', 'ratings', 'release']) {
        const landscape = client.rowElement(key, key, [{ name: 'Category', items: [item] }]);
        assert.match(landscape.innerHTML, /card overflowBackdropCard card-hoverable/);
        assert.match(landscape.innerHTML, /cardPadder cardPadder-overflowBackdrop/);
        assert.match(landscape.innerHTML, /poster\/Backdrop/);
        assert.doesNotMatch(landscape.innerHTML, /overflowPortraitCard/);
    }
});

test('title counts can be configured independently for every section', () => {
    const { client, cfg, overlays } = setup();
    cfg.HideGenreTitleCounts = false;
    cfg.HideRatingTitleCounts = true;
    cfg.HideReleaseTitleCounts = true;
    cfg.HideCollectionTitleCounts = false;

    const genreHtml = client.rowElement('genres', 'Genres', [{ name: 'Action', items: [collections[0]] }]).innerHTML;
    assert.equal(genreHtml.includes('<bdi>1 titles</bdi>'), true);
    for (const key of ['ratings', 'release']) {
        const html = client.rowElement(key, key, [{ name: 'Category', items: [collections[0]] }]).innerHTML;
        assert.equal(html.includes('<bdi>1 titles</bdi>'), false);
    }

    const cats = client.collectionCategories(collections);
    const collectionRow = client.rowElement('collections', 'Collections', cats);
    assert.equal(collectionRow.innerHTML.includes('<bdi>3 titles</bdi>'), true);
    collectionRow.listeners.click({
        target: { closest: selector => selector === '.hf-view-all' ? {} : null },
        preventDefault() {}, stopPropagation() {}
    });
    assert.equal(overlays[0].innerHTML.includes('<bdi>3 titles</bdi>'), true);
});

test('per-section title count settings default to true and are exposed by the client configuration API', () => {
    const configuration = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/PluginConfiguration.cs', 'utf8');
    for (const section of ['Genre', 'Rating', 'Release', 'Collection']) {
        assert.match(configuration, new RegExp(`public bool Hide${section}TitleCounts \\{ get => _hide${section}TitleCounts \\?\\? HideTitleCounts;`));
    }
    assert.match(configuration, /public bool RandomizeGenres \{ get; set; \} = true;/);
    assert.match(configuration, /public bool ShowCollections \{ get; set; \} = true;/);
    assert.match(configuration, /public bool RandomizeCollections \{ get; set; \} = true;/);
    assert.match(controller, /c\.HideGenreTitleCounts/);
    assert.match(controller, /c\.HideRatingTitleCounts/);
    assert.match(controller, /c\.HideReleaseTitleCounts/);
    assert.match(controller, /c\.HideCollectionTitleCounts/);
    const { client } = setup();
    const row = client.rowElement('genres', 'Genres', [{ name: 'Action', items: [collections[0]] }]);
    assert.match(row.innerHTML, /<bdi>1 titles<\/bdi>/);
});

test('per-section movie and TV show settings are exposed and the global Content section is removed', () => {
    const configuration = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/PluginConfiguration.cs', 'utf8');
    for (const field of ['GenreIncludeMovies', 'GenreIncludeSeries', 'RatingIncludeMovies', 'RatingIncludeSeries', 'ReleaseIncludeMovies', 'ReleaseIncludeSeries']) {
        assert.match(configuration, new RegExp('public bool ' + field));
        assert.match(controller, new RegExp('c\\.' + field));
    }
    const html = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/configPage.html', 'utf8');
    assert.doesNotMatch(html, /<legend><h3 class="sectionTitle">Content<\/h3><\/legend>/);
    assert.match(html, /GenreIncludeMovies/);
    assert.match(html, /RatingIncludeSeries/);
    assert.match(html, /ReleaseIncludeMovies/);
});

test('enabled setting defaults to true and is exposed by the client configuration API', () => {
    const configuration = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/PluginConfiguration.cs', 'utf8');
    assert.match(configuration, /public bool Enabled \{ get; set; \} = true;/);
    assert.match(controller, /c\.Enabled/);
    const html = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/configPage.html', 'utf8');
    assert.match(html, /id="Enabled"/);
    assert.match(html, /Enable Home Fusion/);
});

test('genre and collection limits default to unlimited and are exposed by the client configuration API', () => {
    const configuration = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/PluginConfiguration.cs', 'utf8');
    assert.match(configuration, /public int MaxGenres \{ get; set; \}/);
    assert.match(configuration, /public int MaxCollections \{ get; set; \}/);
    assert.match(controller, /c\.MaxGenres/);
    assert.match(controller, /c\.MaxCollections/);
});

test('combine similar genres merges variant items into parent cards', () => {
    const { client, cfg } = setup();
    cfg.CombineSimilarGenres = true;
    cfg.HiddenGenres = 'Adventure|Action & Adventure|War & Politics|Science-Fiction|Sci-Fi & Fantasy|Sci Fi';
    const items = [
        { Id: 'action', Name: 'Action', Genres: ['Action', 'Adventure'] },
        { Id: 'scifi', Name: 'Science Fiction', Genres: ['Science Fiction', 'Sci-Fi & Fantasy'] },
        { Id: 'war', Name: 'War', Genres: ['War', 'War & Politics'] }
    ];
    const cats = client.genreCategories(items);
    assert.equal(cats.some(cat => cat.name === 'Adventure'), false);
    assert.equal(cats.some(cat => cat.name === 'Action & Adventure'), false);
    assert.equal(cats.some(cat => cat.name === 'War & Politics'), false);
    assert.equal(cats.some(cat => cat.name === 'Sci-Fi & Fantasy'), false);
    assert.deepEqual(JSON.parse(JSON.stringify(cats.map(cat => cat.name).sort())), ['Action', 'Science Fiction', 'War']);
    assert.equal(cats.find(cat => cat.name === 'Action').items.length, 1);
    assert.equal(cats.find(cat => cat.name === 'Science Fiction').items.length, 1);
    assert.equal(cats.find(cat => cat.name === 'War').items.length, 1);
});

test('combining genres removes source entries and unchecking restores individual genres', () => {
    const html = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/configPage.html', 'utf8');
    assert.match(html, /function removeCombinedGenreEntries\(\)/);
    assert.match(html, /container\.remove\(\)/);
    assert.match(html, /function restoreIndividualGenres\(\)/);
    assert.match(html, /if \(combineCheckbox\.checked\)/);
    assert.match(html, /else \{[\s\S]*restoreIndividualGenres\(\)/);
    assert.doesNotMatch(html, /RestoreIndividualGenres|Restore individual Genres/);
});

test('combining genres is configurable and can be restored', () => {
    const configuration = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/PluginConfiguration.cs', 'utf8');
    assert.match(configuration, /public bool CombineSimilarGenres \{ get; set; \}/);
    assert.match(controller, /c\.CombineSimilarGenres/);
    const html = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/configPage.html', 'utf8');
    assert.match(html, /id="CombineSimilarGenres"/);
    assert.doesNotMatch(html, /RestoreIndividualGenres|Restore individual Genres/);
});

test('View all genre cards open their matching title grid', () => {
    const { client, overlays } = setup();
    const cats = [
        { name: 'Action', items: [{ Id: 'action-movie', Name: 'Action Movie', Type: 'Movie' }] },
        { name: 'Comedy', items: [{ Id: 'comedy-movie', Name: 'Comedy Movie', Type: 'Movie' }] }
    ];
    client.rowElement('genres', 'Genres', cats);

    const gridClick = client.openCategoryGrid;
    gridClick('Genres', cats, [], true, false);
    const grid = overlays[0];
    const genreCard = { getAttribute: () => '1' };
    grid.gridListener({
        target: { closest: selector => selector === '[data-hf-index]' ? genreCard : null },
        preventDefault() {},
        stopPropagation() {}
    });

    assert.equal(overlays.length, 2);
    assert.match(overlays[1].innerHTML, /Genres: Comedy/);
    assert.match(overlays[1].innerHTML, /Comedy Movie/);
});

test('genre limit applies only to the home row and preserves all cards in View all', () => {
    const cats = [
        { name: 'Action', items: [collections[0]] },
        { name: 'Sport', items: [collections[1]] },
        { name: 'Drama', items: [collections[2]] }
    ];
    for (const limit of [undefined, 0, 1, 2, 10]) {
        const { client, cfg, overlays } = setup();
        cfg.MaxGenres = limit;
        const row = client.rowElement('genres', 'Genres', cats);
        const expected = limit > 0 ? Math.min(limit, cats.length) : cats.length;
        assert.equal((row.innerHTML.match(/overflowBackdropCard/g) || []).length, expected);
        row.listeners.click({
            target: { closest: selector => selector === '.hf-view-all' ? {} : null },
            preventDefault() {}, stopPropagation() {}
        });
        assert.equal((overlays[0].innerHTML.match(/overflowBackdropCard/g) || []).length, cats.length);
    }
});

test('play buttons include playback position for native Jellyfin resume handling', () => {
    const { client, overlays } = setup();
    client.openCategory('Action', [{
        Id: 'movie', Name: 'Movie', Type: 'Movie',
        UserData: { PlaybackPositionTicks: 12345 }
    }]);
    assert.match(overlays[0].innerHTML, /data-positionticks="12345"/);
    assert.match(overlays[0].innerHTML, /data-action="resume" title="Play"/);
});

test('play and resume dismiss the category overlay after native click handling, while More keeps it open', () => {
    for (const action of ['resume', 'play', 'menu']) {
        const { client, overlays, timers, windowListeners } = setup();
        client.openCategory('Genres: Action', [{ Id: 'movie', Name: 'Movie', Type: 'Movie' }]);
        const overlay = overlays[0];
        const card = { getAttribute: () => 'movie' };
        const button = {
            getAttribute: name => name === 'data-action' ? action : null,
            hasAttribute: () => false
        };
        // A click on the inner play icon must resolve to the containing button.
        overlay.gridListener({
            target: { closest: selector => selector === '[data-hf-item]' ? card : selector === 'button' ? button : null },
            preventDefault() { assert.fail('Native action must not be prevented'); },
            stopImmediatePropagation() { assert.fail('Native action must receive the click'); }
        });
        assert.equal(overlay.removed, false, 'Keep the grid attached during native click handling');
        assert.equal(windowListeners.has('hashchange'), true);
        assert.equal(timers.length, action === 'menu' ? 0 : 1);
        timers.forEach(callback => callback());
        assert.equal(overlay.removed, action !== 'menu');
        assert.equal(windowListeners.has('hashchange'), action === 'menu');
    }
});

test('injects collections without movie or series items and applies the chosen position', async () => {
    const { client, rows, calls, errors } = setup({ collections, position: 'top' });
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(errors, []);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].attributes['data-homefusion'], 'collections');
    assert.equal(rows[0].attributes['data-hf-pos'], 'top');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.IncludeItemTypes, 'BoxSet');
});

test('empty or disabled collections do not create an empty section', async () => {
    for (const options of [{ collections: [] }, { enabled: false, collections }]) {
        const { client, rows, errors } = setup(options);
        client.tryInject();
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(errors, []);
        assert.equal(rows.length, 0);
    }
});

test('empty item and collection loads are reused until their cache expires', async () => {
    const { client, calls, rows, errors, cfg, timers } = setup({
        otherRows: ['genres', 'ratings', 'release'].map(Key => ({ Key, Enabled: true }))
    });
    Object.assign(cfg, {
        GenreIncludeMovies: true, RatingIncludeMovies: true, ReleaseIncludeSeries: true
    });
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(errors, []);
    assert.equal(rows.length, 0);
    assert.deepEqual(calls.map(call => call.options.IncludeItemTypes), ['Movie', 'Series', 'BoxSet']);
    timers.forEach(callback => callback());
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls.map(call => call.options.IncludeItemTypes),
        ['Movie', 'Series', 'BoxSet', 'Movie', 'Series', 'BoxSet']);
});

test('item caches are isolated by server and user and failed loads are retried', async () => {
    let attempts = 0;
    const { client, api, calls } = setup({
        itemRequest: () => ++attempts === 1 ? Promise.reject(new Error('unavailable')) : Promise.resolve({ Items: [] })
    });
    await assert.rejects(client.loadItems(true, false), /unavailable/);
    await client.loadItems(true, false);
    await client.loadItems(true, false);
    api.getCurrentUserId = () => 'another-user';
    await client.loadItems(true, false);
    api.serverId = () => 'another-server';
    await client.loadItems(true, false);
    assert.deepEqual(calls.map(call => call.user), ['user', 'user', 'another-user', 'another-user']);
});

test('other rows still render when the user has no collections', async () => {
    const { client, rows, errors } = setup({
        items: [{ Id: 'movie', CommunityRating: 9, BackdropImageTags: ['tag'] }],
        otherRows: [{ Key: 'ratings', Enabled: true, Position: 'bottom' }]
    });
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(errors, []);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].attributes['data-homefusion'], 'ratings');
});

test('rows share item requests only when their movie and series filters match', async () => {
    for (const ratingSeries of [false, true]) {
        const { client, rows, calls, errors, cfg } = setup({
            enabled: false,
            filterItems: true,
            items: [
                { Id: 'movie', Type: 'Movie', Genres: ['Film'], CommunityRating: 9, ProductionYear: 2020 },
                { Id: 'series', Type: 'Series', Genres: ['TV'], CommunityRating: 4, ProductionYear: 2011 }
            ],
            otherRows: ['genres', 'ratings', 'release'].map(Key => ({ Key, Enabled: true }))
        });
        Object.assign(cfg, {
            GenreIncludeMovies: true, GenreIncludeSeries: false,
            RatingIncludeMovies: !ratingSeries, RatingIncludeSeries: ratingSeries,
            ReleaseIncludeMovies: true, ReleaseIncludeSeries: false
        });
        client.tryInject();
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(errors, []);
        assert.deepEqual(calls.map(call => call.options.IncludeItemTypes), ratingSeries ? ['Movie', 'Series'] : ['Movie']);
        assert.deepEqual(rows.map(row => row.attributes['data-homefusion']), ['genres', 'ratings', 'release']);
        assert.match(rows[0].innerHTML, /Film/);
        assert.doesNotMatch(rows[0].innerHTML, />TV</);
        assert.match(rows[1].innerHTML, ratingSeries ? /4 Stars/ : /8 - 10 Stars/);
        assert.match(rows[2].innerHTML, /2020/);
        assert.doesNotMatch(rows[2].innerHTML, /2010/);
    }
});

test('coordinates unique images across genres, ratings, release dates and collections', async () => {
    assert.deepEqual(configuredRowOrder, ['collections', 'genres', 'ratings', 'release']);
    const items = Array.from({ length: 8 }, (_, index) => ({
        Id: `movie${index}`, Genres: ['Action'], CommunityRating: 9,
        ProductionYear: 2020, BackdropImageTags: ['tag']
    }));
    const { client, rows, errors } = setup({
        items,
        collections: [{ ...items[0], Name: 'Collection', ChildCount: 2 }],
        otherRows: ['genres', 'ratings', 'release'].map(Key => ({ Key, Enabled: true, Position: 'bottom' }))
    });
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(errors, []);
    assert.deepEqual(rows.map(row => row.attributes['data-homefusion']), ['collections', 'genres', 'ratings', 'release']);
    const images = rows.flatMap(row =>
        [...row.innerHTML.matchAll(/background-image:url\('([^']+)'\)/g)].map(match => match[1]));
    assert.equal(images.length, 6);
    assert.equal(new Set(images).size, 6);
    assert.match(rows[0].innerHTML, /movie0\/Backdrop/);
});

test('repeats across rows only when the matching library has too few images', async () => {
    const { client, rows, errors } = setup({
        items: [{ Id: 'only', Genres: ['Action'], CommunityRating: 9, ProductionYear: 2020, BackdropImageTags: ['tag'] }],
        otherRows: ['genres', 'ratings', 'release'].map(Key => ({ Key, Enabled: true, Position: 'bottom' }))
    });
    client.tryInject();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(errors, []);
    assert.equal(rows.length, 3);
    const html = rows.map(row => row.innerHTML).join('');
    assert.equal([...html.matchAll(/background-image:url/g)].length, 5);
    assert.doesNotMatch(html, /cardImageIcon/);
});

test('collection rows use existing native section placement and fall back to bottom', () => {
    const { client } = setup();
    const row = {};
    let placedAfter;
    let appended;
    const anchor = {
        hasAttribute: () => false,
        querySelector: selector => selector === '.homeLibraryButtonContainer' ? {} : null,
        insertAdjacentElement: (position, element) => { placedAfter = { position, element }; }
    };
    const sections = { children: [anchor], appendChild: element => { appended = element; } };
    client.placeRow(row, sections, 'after-my-media');
    assert.deepEqual(placedAfter, { position: 'afterend', element: row });
    client.placeRow(row, sections, 'after-next-up');
    assert.equal(appended, row);
});

test('collection settings load and save through the dashboard form', async () => {
    const html = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/configPage.html', 'utf8');
    const elements = new Map([...html.matchAll(/id="([^"]+)"/g)].map(match => [match[1], {
        _value: '', get value() { return this._value; }, set value(value) { this._value = String(value); },
        checked: false, addEventListener(event, listener) { this[event] = listener; },
        focus() {},
        append() {}, querySelectorAll: () => []
    }]));
    const form = { addEventListener(event, listener) { this[event] = listener; } };
    const page = elements.get('HomeFusionConfigPage');
    page.querySelector = selector => selector === 'form' ? form : elements.get(selector.slice(1));
    page.querySelectorAll = () => [];
    const cfg = { ShowCollections: true, RandomizeCollections: false, CollectionsPosition: 'after-next-up', GenreIncludeMovies: true, GenreIncludeSeries: false, RatingIncludeMovies: true, RatingIncludeSeries: true, ReleaseIncludeMovies: false, ReleaseIncludeSeries: true, HideGenreTitleCounts: true, HideRatingTitleCounts: true, HideReleaseTitleCounts: false, HideCollectionTitleCounts: true, MaxGenres: 3, MaxCollections: 2, HideCardSecondaryText: true, HideMyMediaCardText: true };
    let saved;
    const errors = [];
    vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/i)[1], {
        document: { querySelector: () => page },
        Dashboard: {
            showLoadingMsg() {}, hideLoadingMsg() {}, processPluginConfigurationUpdateResult() {},
            alert: message => errors.push(message)
        },
        ApiClient: {
            getPluginConfiguration: async () => ({ ...cfg }),
            getCurrentUserId: () => 'user', getUrl: () => 'Genres',
            getJSON: async () => ({ Items: [] }),
            updatePluginConfiguration: async (id, config) => { saved = config; }
        }
    });
    page.pageshow();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(elements.get('ShowCollections').checked, true);
    assert.equal(elements.get('RandomizeCollections').checked, false);
    assert.equal(elements.get('CollectionsPosition').value, 'after-next-up');
    assert.equal(elements.get('HideGenreTitleCounts').checked, true);
    assert.equal(elements.get('HideRatingTitleCounts').checked, true);
    assert.equal(elements.get('HideReleaseTitleCounts').checked, false);
    assert.equal(elements.get('HideCollectionTitleCounts').checked, true);
    assert.equal(elements.get('GenreIncludeMovies').checked, true);
    assert.equal(elements.get('GenreIncludeSeries').checked, false);
    assert.equal(elements.get('RatingIncludeMovies').checked, true);
    assert.equal(elements.get('RatingIncludeSeries').checked, true);
    assert.equal(elements.get('ReleaseIncludeMovies').checked, false);
    assert.equal(elements.get('ReleaseIncludeSeries').checked, true);
    assert.equal(elements.get('HideCardSecondaryText').checked, true);
    assert.equal(elements.get('HideMyMediaCardText').checked, true);
    assert.equal(elements.get('MaxGenres').value, '3');
    assert.equal(elements.get('MaxCollections').value, '2');
    elements.get('RandomizeCollections').checked = true;
    elements.get('CollectionsPosition').value = 'after-my-media';
    elements.get('HideGenreTitleCounts').checked = false;
    elements.get('HideRatingTitleCounts').checked = false;
    elements.get('HideReleaseTitleCounts').checked = true;
    elements.get('HideCollectionTitleCounts').checked = false;
    elements.get('GenreIncludeMovies').checked = false;
    elements.get('GenreIncludeSeries').checked = true;
    elements.get('RatingIncludeMovies').checked = false;
    elements.get('RatingIncludeSeries').checked = true;
    elements.get('ReleaseIncludeMovies').checked = true;
    elements.get('ReleaseIncludeSeries').checked = false;
    elements.get('HideCardSecondaryText').checked = false;
    elements.get('HideMyMediaCardText').checked = false;
    elements.get('MaxGenres').value = '4';
    elements.get('MaxCollections').value = '1';
    form.submit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(errors, []);
    assert.equal(saved.ShowCollections, true);
    assert.equal(saved.RandomizeCollections, true);
    assert.equal(saved.CollectionsPosition, 'after-my-media');
    assert.equal(saved.HideGenreTitleCounts, false);
    assert.equal(saved.HideRatingTitleCounts, false);
    assert.equal(saved.HideReleaseTitleCounts, true);
    assert.equal(saved.HideCollectionTitleCounts, false);
    assert.equal(saved.GenreIncludeMovies, false);
    assert.equal(saved.GenreIncludeSeries, true);
    assert.equal(saved.RatingIncludeMovies, false);
    assert.equal(saved.RatingIncludeSeries, true);
    assert.equal(saved.ReleaseIncludeMovies, true);
    assert.equal(saved.ReleaseIncludeSeries, false);
    assert.equal(saved.HideCardSecondaryText, false);
    assert.equal(saved.HideMyMediaCardText, false);
    assert.equal(saved.MaxGenres, 4);
    assert.equal(saved.MaxCollections, 1);
    for (const invalid of ['', '-1', '1.5', '2147483648']) {
        saved = undefined;
        elements.get('MaxGenres').value = invalid;
        form.submit({ preventDefault() {} });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(saved, undefined);
        assert.match(errors.pop(), /whole number/);
    }
    elements.get('MaxGenres').value = '0';
    form.submit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(saved.MaxGenres, 0);
    for (const invalid of ['', '-1', '1.5', '2147483648']) {
        saved = undefined;
        elements.get('MaxCollections').value = invalid;
        form.submit({ preventDefault() {} });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(saved, undefined);
        assert.match(errors.pop(), /whole number/);
    }
    elements.get('MaxCollections').value = '0';
    form.submit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(saved.MaxCollections, 0);
});

test('saved genre combining is applied after genres load and before saving', async () => {
    const html = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/configPage.html', 'utf8');
    for (const combined of [true, false]) {
        function element() {
            return {
                children: [], checked: false, _value: '', textContent: '',
                get value() { return this._value; }, set value(value) { this._value = String(value); },
                set innerHTML(value) { this.children = []; },
                append(...children) { children.forEach(child => { child.parent = this; this.children.push(child); }); },
                remove() { this.parent.children = this.parent.children.filter(child => child !== this); },
                setAttribute() {}, addEventListener(event, listener) { this[event] = listener; },
                querySelector(selector) { return this.querySelectorAll(selector)[0]; },
                querySelectorAll(selector) {
                    const descendants = this.children.flatMap(child => [child, ...child.querySelectorAll('*')]);
                    return descendants.filter(child => selector === '*' ||
                        (selector === '.checkboxContainer' && child.className === 'checkboxContainer') ||
                        (selector === 'input' && child.type === 'checkbox') ||
                        (selector === 'input:checked' && child.type === 'checkbox' && child.checked));
                }
            };
        }
        const elements = new Map([...html.matchAll(/id="([^"]+)"/g)].map(match => [match[1], element()]));
        const page = elements.get('HomeFusionConfigPage');
        const form = element();
        page.querySelector = selector => selector === 'form' ? form : elements.get(selector.slice(1));
        page.querySelectorAll = () => [];
        const config = {
            CombineSimilarGenres: combined, HiddenGenres: 'Action|Adventure|Drama',
            GenreIncludeMovies: true, RatingIncludeMovies: true, ReleaseIncludeMovies: true,
            MaxGenres: 0, MaxCollections: 0
        };
        let resolveGenres;
        let saved;
        vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {
            document: { querySelector: () => page, createElement: element },
            Dashboard: {
                showLoadingMsg() {}, hideLoadingMsg() {}, processPluginConfigurationUpdateResult() {},
                alert: message => assert.fail(message)
            },
            ApiClient: {
                getPluginConfiguration: async () => ({ ...config }),
                getCurrentUserId: () => 'user', getUrl: () => 'Genres',
                getJSON: () => new Promise(resolve => { resolveGenres = resolve; }),
                updatePluginConfiguration: async (id, value) => { saved = value; }
            }
        });
        page.pageshow();
        await new Promise(resolve => setImmediate(resolve));
        resolveGenres({ Items: ['Action', 'Adventure', 'Drama'].map(Name => ({ Name })) });
        await new Promise(resolve => setImmediate(resolve));
        const inputs = elements.get('HiddenGenresList').querySelectorAll('input');
        assert.deepEqual(inputs.map(input => [input.value, input.checked]), combined ?
            [['Action', false], ['Drama', true]] : [['Action', true], ['Adventure', true], ['Drama', true]]);
        form.submit({ preventDefault() {} });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(saved.HiddenGenres, combined ? 'Drama' : 'Action|Adventure|Drama');

        const checkbox = elements.get('CombineSimilarGenres');
        if (!combined) {
            checkbox.checked = true;
            checkbox.change();
        }
        elements.get('HiddenGenresList').querySelectorAll('input').find(input => input.value === 'Drama').checked = false;
        checkbox.checked = false;
        checkbox.change();
        resolveGenres({ Items: ['Action', 'Adventure', 'Drama'].map(Name => ({ Name })) });
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(elements.get('HiddenGenresList').querySelectorAll('input').map(input => [input.value, input.checked]),
            [['Action', false], ['Adventure', true], ['Drama', false]]);
        form.submit({ preventDefault() {} });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(saved.HiddenGenres, 'Adventure');

        checkbox.checked = true;
        checkbox.change();
        checkbox.checked = false;
        checkbox.change();
        resolveGenres({ Items: ['Action', 'Adventure', 'Drama'].map(Name => ({ Name })) });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(elements.get('HiddenGenresList').querySelectorAll('input').find(input => input.value === 'Adventure').checked, true);
    }
});

test('card text tweaks apply only when enabled', async () => {
    const configuration = readFileSync('Jellyfin.Plugin.HomeFusion/Configuration/PluginConfiguration.cs', 'utf8');
    for (const [key, css] of [
        ['HideCardSecondaryText', '.hf-native-movie-year,.hf-movie-year{display:none !important;}'],
        ['HideMyMediaTitle', '.hf-my-media > .sectionTitle,.hf-my-media > .verticalSection > .sectionTitle{visibility:hidden !important;}'],
        ['HideMyMediaCardText', '.hf-my-media .cardText{visibility:hidden !important;}']
    ]) {
        assert.match(configuration, new RegExp(`public bool ${key} \\{ get; set; \\}`));
        assert.match(controller, new RegExp(`c\\.${key}`));
        for (const enabled of [undefined, false, true]) {
            let style;
            const context = vm.createContext({
                document: {
                    getElementById: () => null,
                    createElement: () => ({}),
                    querySelector: () => null,
                    querySelectorAll: () => [],
                    head: { appendChild(element) { style = element; } }
                }
            });

            context.testConfig = { [key]: enabled };
            vm.runInContext(source.slice(0, source.indexOf('    new MutationObserver')) + `
                config = testConfig;
                globalThis.applyTweaks = applyTweaks;
            })();`, context);
            context.applyTweaks();
            await new Promise(resolve => setImmediate(resolve));
            assert.equal(style.textContent, enabled ? css : '');
        }
    }
});

test('movie year detection only marks standalone years on native movie cards', () => {
    function text(value) {
        const classes = new Set();
        return {
            textContent: value, classes,
            classList: {
                contains: name => classes.has(name),
                add: name => classes.add(name),
                remove: name => classes.delete(name)
            }
        };
    }
    const movieYear = text('2024');
    const localizedYear = text('٢٠٢٤');
    const movieDetails = text('2024 • 8.2');
    const selectors = [];
    const context = vm.createContext({
        document: { querySelectorAll(selector) {
            selectors.push(selector);
            return [movieYear, localizedYear, movieDetails];
        } }
    });
    vm.runInContext(source.slice(0, source.indexOf('    new MutationObserver')) + `
        hideMovieYears = true;
        globalThis.markMovieYears = markMovieYears;
    })();`, context);
    context.markMovieYears();
    assert.deepEqual(selectors, ['.card[data-type="Movie"] .cardText.cardText-secondary']);
    assert.equal(movieYear.classes.has('hf-native-movie-year'), true);
    assert.equal(localizedYear.classes.has('hf-native-movie-year'), true);
    assert.equal(movieDetails.classes.has('hf-native-movie-year'), false);
    movieYear.textContent = 'New details';
    context.markMovieYears();
    assert.equal(movieYear.classes.has('hf-native-movie-year'), false);
});

test('HomeFusion grid marks movie years without hiding ratings or TV years', () => {
    const { client, overlays } = setup();
    client.openCategory('Titles', [
        { Id: 'movie', Name: 'Movie', Type: 'Movie', ProductionYear: 2024, CommunityRating: 8.5 },
        { Id: 'tv', Name: 'Show', Type: 'Series', ProductionYear: 2023, CommunityRating: 7.5 }
    ]);
    assert.match(overlays[0].innerHTML, /<span class="hf-movie-year">2024 • <\/span>★ 8\.5/);
    assert.match(overlays[0].innerHTML, /<span>2023 • <\/span>★ 7\.5/);
});

test('My Media targeting follows library content instead of row position and survives rerendering', () => {
    function section({ title, library = false, plugin = false }) {
        const classes = new Set();
        return {
            title, library, plugin, classes,
            classList: {
                contains: name => classes.has(name),
                add: name => classes.add(name),
                remove: name => classes.delete(name)
            },
            hasAttribute: () => plugin,
            querySelector(selector) {
                if (selector === '.sectionTitle') return this.title ? { textContent: this.title } : null;
                return this.library && selector.includes(this.library) ? {} : null;
            }
        };
    }
    const context = vm.createContext({
        window: { Globalize: { translate: key => key === 'HeaderMyMedia' ? 'Mes médias' : key } }
    });
    vm.runInContext(source.slice(0, source.indexOf('    new MutationObserver')) + `
        myMediaTweaksEnabled = true;
        globalThis.markMyMediaSections = markMyMediaSections;
    })();`, context);
    const first = section({ title: 'Continue Watching' });
    const library = section({ title: 'Bibliothèque', library: '.homeLibraryButtonContainer' });
    const plugin = section({ title: 'My Media', plugin: true });
    const sections = { children: [first, library, plugin] };
    context.markMyMediaSections(sections);
    assert.equal(first.classes.has('hf-my-media'), false);
    assert.equal(library.classes.has('hf-my-media'), true);
    assert.equal(plugin.classes.has('hf-my-media'), false);

    library.library = false;
    library.title = 'Latest Movies';
    const replaced = section({ title: 'Mes médias' });
    sections.children = [replaced, library, first, plugin];
    context.markMyMediaSections(sections);
    assert.equal(replaced.classes.has('hf-my-media'), true);
    assert.equal(library.classes.has('hf-my-media'), false);
    replaced.title = 'Bibliothèque';
    replaced.library = '.card[data-type="CollectionFolder"]';
    context.markMyMediaSections(sections);
    assert.equal(replaced.classes.has('hf-my-media'), true);
    replaced.library = '.card[data-type="UserView"]';
    context.markMyMediaSections(sections);
    assert.equal(replaced.classes.has('hf-my-media'), true);
});
