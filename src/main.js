import { handleIncomingRedirect } from '@inrupt/solid-client-authn-browser';
import { session, setupPod, createNote, loadInbox, onPodLog } from './solid.js';
import { loadFeed } from './feed.js';
import { h, setCopy, avatar, displayName, timeAgo, podLink, busy, lazyVideo, loginView, inboxView, logView, whoToFollow } from './social-ui.js';
import { APPS, appDoc, docOf, handle, isPublicPost } from './rdf.js';
import './style.css';

setCopy({
  appName: 'bird',
  loginTitle: 'Happening now',
  loginSub: 'Join today.',
  loginServer: 'Solid pod provider',
  loginButton: 'Sign in with Solid',
  loginNote: 'Your posts stay in your own pod. bird has no servers of its own.',
  openInPod: 'View in pod',
  follow: 'Follow',
  following: 'Following',
  requested: 'Pending',
  sending: '...',
  loading: 'Loading...',
  accept: 'Accept',
  decline: 'Decline',
  accepted: 'You follow each other now',
  seePosts: 'See posts',
  wantsToFollow: 'wants to follow you',
  requestsTitle: 'Follower requests',
  noRequestsTitle: 'You don\'t have any follower requests',
  noRequests: 'When someone asks to follow you, the request lands in',
  yourInbox: 'your pod\'s inbox.',
  logTitle: 'Your pod',
  logIntro: 'Everything bird wrote since you signed in. Nothing is stored anywhere else:',
  logEmpty: 'Nothing here yet.',
  whoTitle: 'Who to follow',
  followedBy: (n) => `Followed by ${n}`,
  noSuggestions: 'Follow someone to get suggestions.',
  byWebId: 'Follow by WebID',
});

const root = document.getElementById('app');

function composer(me, onPosted) {
  const text = h('textarea', { maxlength: 280, placeholder: 'What is happening?!', rows: 2, 'aria-label': 'Post text' });
  const audience = h('select', { class: 'audience', 'aria-label': 'Audience' },
    h('option', { value: 'public' }, 'Everyone'), h('option', { value: 'followers' }, 'Followers only'));
  const count = h('span', { class: 'muted' }, '');
  const btn = h('button', { class: 'primary', disabled: true }, 'Post');
  text.addEventListener('input', () => {
    count.textContent = text.value.length > 260 ? 280 - text.value.length : '';
    btn.disabled = !text.value.trim();
  });
  btn.addEventListener('click', () => busy(btn, 'Posting...', async () => {
    await createNote(me, text.value.trim(), audience.value === 'public');
    text.value = '';
    btn.textContent = 'Post';
    onPosted();
  }));
  return h('div', { class: 'composer' }, avatar(me.webId, me.name),
    h('div', { class: 'grow' }, audience, text, h('div', { class: 'composer-bar' }, h('span', {}), h('span', {}, count, ' ', btn))));
}

function postCard(me, row) {
  const isVideo = row.type.endsWith('Video');
  const viaFriend = row.via && row.author !== me.webId && !me.knows.includes(row.author);
  return h('article', { class: 'post' },
    viaFriend && h('div', { class: 'context muted' }, `Followed by ${displayName(row.via)}`),
    h('div', { class: 'post-main' }, avatar(row.author, row.name),
      h('div', { class: 'grow' },
        h('div', { class: 'meta' }, h('b', {}, displayName(row.author, row.name)),
          !isPublicPost(row.post) && h('span', { class: 'lock', title: 'Followers only' }, ' \u{1F512}'),
          h('span', { class: 'muted' }, ` @${handle(row.author)} · ${timeAgo(row.published)}`)),
        h('p', { class: 'text' }, (isVideo ? row.caption : row.content) || ''),
        isVideo && row.url && lazyVideo(row.url, { controls: true, class: 'media' }),
        h('div', { class: 'actions muted' }, podLink(docOf(row.post)), isVideo && h('span', {}, 'from ping-pong')))));
}

function homeView(me, reload) {
  let tab = sessionStorage.getItem('tab') || 'forYou';
  const tabs = h('div', { class: 'tabs' });
  const status = h('div', { class: 'status' }, h('p', { class: 'muted' }, 'Loading...'));
  const list = h('div', {});
  const posts = new Map();
  let queued = false;
  const render = () => {
    queued = false;
    const visible = [...posts.values()].filter((p) => tab === 'forYou' || p.direct);
    list.replaceChildren(...visible.sort((a, b) => b.time - a.time).map((p) => p.el));
    tabs.replaceChildren(...[['forYou', 'For you'], ['following', 'Following']].map(([id, label]) =>
      h('button', { class: id === tab ? 'active' : '', onclick: () => { tab = id; sessionStorage.setItem('tab', id); render(); } }, h('span', {}, label))));
  };
  render();
  loadFeed(me.webId, (row) => {
    if (posts.has(row.post)) return;
    const direct = row.author === me.webId || me.knows.includes(row.author);
    posts.set(row.post, { time: new Date(row.published), direct, el: postCard(me, row) });
    if (!queued) {
      queued = true;
      requestAnimationFrame(render);
    }
  }).then(() => {
    status.replaceChildren(posts.size
      ? h('button', { class: 'show-new', onclick: reload }, 'Show new posts')
      : h('div', { class: 'empty' }, h('h3', {}, 'Welcome to bird!'), h('p', { class: 'muted' }, 'This is the best place to see what\'s happening with your friends. Find some people to follow now.')));
  }).catch((e) => status.replaceChildren(h('p', { class: 'error' }, e.message)));
  return h('section', {}, tabs, composer(me, reload), status, list);
}

async function start(webId) {
  root.replaceChildren(h('p', { class: 'loading' }, 'Loading...'));
  const me = await setupPod(webId);

  const main = h('main', {});
  const badge = h('span', { class: 'badge', hidden: true });
  const setBadge = (n) => { badge.textContent = n; badge.hidden = !n; };
  const dialog = h('dialog', {});
  const routes = {
    '': ['Home', () => homeView(me, show)],
    inbox: ['Notifications', () => inboxView(me, setBadge)],
    log: ['Your pod', () => logView(me)],
  };
  const route = () => location.hash.replace(/^#\/?/, '');
  function show() {
    const [title, view] = routes[route()] || routes[''];
    main.replaceChildren(h('header', {}, h('h1', {}, title)), view());
    nav.querySelectorAll('a[data-r]').forEach((a) => a.classList.toggle('active', a.dataset.r === route()));
  }
  dialog.append(h('button', { class: 'ghost close', onclick: () => dialog.close(), 'aria-label': 'Close' }, 'X'),
    composer(me, () => { dialog.close(); location.hash = '#/'; show(); }));

  const nav = h('nav', {},
    h('a', { href: '#/', class: 'brand' }, 'bird'),
    h('a', { href: '#/', 'data-r': '' }, 'Home'),
    h('a', { href: '#/inbox', 'data-r': 'inbox' }, 'Notifications ', badge),
    h('a', { href: '#/log', 'data-r': 'log' }, 'Your pod'),
    h('button', { class: 'primary big', onclick: () => dialog.showModal() }, 'Post'),
    h('div', { class: 'me' }, avatar(me.webId, me.name),
      h('div', { class: 'grow' }, h('b', {}, displayName(me.webId, me.name)), h('div', { class: 'muted' }, '@' + handle(me.webId))),
      h('button', { class: 'ghost', onclick: () => session.logout().then(() => location.reload()) }, 'Log out')));

  const aside = h('aside', {}, whoToFollow(me),
    h('section', {}, h('h2', {}, 'Your pod'),
      h('div', { class: 'list' }, [
        ['Profile', docOf(me.webId)],
        ['Public posts', appDoc(me.storage, APPS[0], true)], ['Followers-only posts', appDoc(me.storage, APPS[0], false)],
        ['Follower requests', me.inbox], ['Followers', me.followersDoc], ['Type index', me.typeIndex],
      ].map(([label, url]) => h('div', { class: 'row' }, h('span', { class: 'grow' }, label), podLink(url, 'View'))))));

  root.replaceChildren(h('div', { class: 'layout' }, nav, main, aside), dialog);
  window.addEventListener('hashchange', show);
  onPodLog(() => route() === 'log' && show());
  loadInbox(me).then((items) => setBadge(items.length)).catch(() => {});
  show();
}

handleIncomingRedirect({ restorePreviousSession: true })
  .then(() => (session.info.isLoggedIn ? start(session.info.webId) : root.replaceChildren(loginView())))
  .catch((e) => root.replaceChildren(h('p', { class: 'error' }, e.message)));
