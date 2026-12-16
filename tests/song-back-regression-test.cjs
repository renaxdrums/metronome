const assert = require('assert');
const { start } = require('./audio-harness.cjs');
(async () => {
  const r = await start();
  for (const width of [390, 1365]) {
    const p = await r.browser.newPage({ viewport: { width, height: 850 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(r.url + '/previous');
    await p.goto(r.url);
    await p.waitForFunction(() => window.RENAX_SONGS);
    assert.equal(await p.evaluate(() => history.state.renaxNavigation.depth), 0);
    if (width < 600) {
      await p.locator('#index2SettingsBtn').click();
      await p.waitForFunction(() => history.state.renaxNavigation.screen.settings);
      await p.goBack();
      assert(!(await p.locator('#index2SettingsPanel').isVisible()));
      await p.goForward();
      await p.locator('#index2SettingsPanel').waitFor({ state: 'visible' });
      assert(await p.locator('#index2SettingsPanel').isVisible());
      await p.goBack();
      await p.waitForFunction(() => !history.state.renaxNavigation.screen.settings);
    }
    await require('./audio-harness.cjs').openPlaylist(p);
    await p.locator('#songPane .track-create').click();
    await p.waitForFunction(
      () =>
        history.state.renaxNavigation.screen.songs.view === 'detail' &&
        history.state.renaxNavigation.parent?.songs?.view === 'playlist',
    );
    await p.waitForTimeout(80);
    for (
      let back = 0;
      back < 4 && (await p.evaluate(() => RENAX_SONGS.navigation.view !== 'playlist'));
      back++
    ) {
      const depth = await p.evaluate(() => history.state.renaxNavigation.depth);
      await p.goBack();
      await p.waitForFunction((d) => history.state.renaxNavigation.depth < d, depth);
    }
    await p.waitForFunction(() => RENAX_SONGS.navigation.view === 'playlist');
    if (width < 600) await p.locator('#workspaceMobileViews [data-pane=seq]').click();
    await p.locator('#songPane .track-create').waitFor({ state: 'visible' });
    assert(await p.locator('#songPane .track-create').isVisible());
    await p.goForward();
    await p.waitForFunction(() => RENAX_SONGS.navigation.view === 'detail');
    if (width < 600) await p.locator('#workspaceMobileViews [data-pane=seq]').click();
    await p.getByLabel('Titre du track', { exact: true }).waitFor({ state: 'visible' });
    assert(await p.getByLabel('Titre du track', { exact: true }).isVisible());
    await p.reload();
    await p.waitForFunction(() => window.RENAX_SONGS?.navigation.view === 'detail');
    if (width < 600) await p.locator('#workspaceMobileViews [data-pane=seq]').click();
    await p.getByLabel('Titre du track', { exact: true }).waitFor({ state: 'visible' });
    assert(await p.getByLabel('Titre du track', { exact: true }).isVisible());
    for (
      let back = 0;
      back < 5 && (await p.evaluate(() => RENAX_SONGS.navigation.view !== 'playlist'));
      back++
    ) {
      await p.goBack();
      await p.waitForTimeout(100);
    }
    await p.waitForFunction(() => RENAX_SONGS.navigation.view === 'playlist');
    const duplicateDepth = await p.evaluate(() => history.state.renaxNavigation.depth);
    await p.locator('.song-playlist-card .song-more[aria-haspopup=menu]').first().click();
    await p.getByRole('menuitem', { name: 'Dupliquer', exact: true }).click();
    assert.equal(await p.locator('.song-playlist-card').count(), 2);
    assert.equal(await p.evaluate(() => history.state.renaxNavigation.depth), duplicateDepth);
    await p.locator('.song-playlist-card').last().dblclick();
    await p.waitForFunction(() => RENAX_SONGS.navigation.view === 'detail');
    await p.waitForTimeout(80);
    await p.goBack();
    await p.waitForFunction(() => history.state.renaxNavigation.screen.songs.view === 'playlist');
    await p.goForward();
    await p.waitForFunction(() => history.state.renaxNavigation.screen.songs.view === 'detail');
    await p.getByRole('button', { name: 'Retour à la playlist', exact: true }).click();
    await p.waitForFunction(() => history.state.renaxNavigation.screen.songs.view === 'playlist');
    await p.goBack();
    await p.waitForFunction(() => RENAX_SONGS.navigation.view === 'playlists');
    await p
      .getByRole('button', { name: 'Nouvelle playlist', exact: true })
      .waitFor({ state: 'visible' });
    assert(await p.getByRole('button', { name: 'Nouvelle playlist', exact: true }).isVisible());
    await p.goBack();
    await p.waitForFunction(() => RENAX_SONGS.navigation.view === 'home');
    await p
      .locator('#songsHome')
      .getByRole('button', { name: 'Playlist', exact: true })
      .waitFor({ state: 'visible' });
    assert(
      await p
        .locator('#songsHome')
        .getByRole('button', { name: 'Playlist', exact: true })
        .isVisible(),
    );
    for (
      let back = 0;
      back < 5 && (await p.evaluate(() => document.body.dataset.workspace !== 'metronome'));
      back++
    ) {
      await p.goBack();
      await p.waitForTimeout(100);
    }
    await p.waitForFunction(() => document.body.dataset.workspace === 'metronome');
    await p.locator('.panel-visu').waitFor({ state: 'visible' });
    assert(await p.locator('.panel-visu').isVisible());
    assert.equal(await p.evaluate(() => history.state.renaxNavigation.depth), 0);
    await p.goBack();
    assert(p.url().endsWith('/previous'));
    assert.deepEqual(errors, []);
    console.log(width, 'Retour/Avancer, retour interface, rechargement, sortie normale: OK');
    await p.close();
  }
  await r.browser.close();
  r.server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
