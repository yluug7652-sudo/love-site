/* Vercel Web Analytics (статистика посещений). Работает только на Vercel.
   В адресе после # лежит сама открытка (имена, записка), поэтому в статистику уходит только тип страницы. */
(function () {
  var h = location.hostname;
  if (location.protocol === 'file:' || h === 'localhost' || h === '127.0.0.1') return;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va('beforeSend', function (e) {
    try {
      var u = new URL(e.url), k = u.hash.slice(1);
      u.hash = ''; u.search = '';
      if (/^[gc]-/.test(k)) u.pathname = '/card';
      else if (/^[ij]-/.test(k)) u.pathname = '/invite-guest';
      e.url = u.toString();
    } catch (err) { /* ничего */ }
    return e;
  });
  var s = document.createElement('script'); s.defer = true; s.src = '/_vercel/insights/script.js';
  document.head.appendChild(s);
})();
