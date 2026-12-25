/* Подключается в <head> без defer: ставит тему до отрисовки, чтобы не мигал светлый фон. */
(function(){try{var s=localStorage.getItem('theme');var d=s?s==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=d?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}})();
// Fragment links share a public HTML shell. Set private metadata before the first render.
if (/^#[cgij]-/.test(location.hash)) {
  const robots = document.createElement('meta');
  robots.name = 'robots';
  robots.content = 'noindex,nofollow,noarchive';
  document.head.append(robots);
}
