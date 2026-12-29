// Keep the presentation usable even if the comparison UI fails to initialize.
(() => {
  'use strict';
  const film = document.querySelector('.film');
  const video = film.querySelector('video');
  const start = film.querySelector('#startFilm');
  const notice = film.querySelector('#filmNotice');
  const message = notice.querySelector('[role="status"]');
  const retry = notice.querySelector('button');
  const chapters = [...document.querySelectorAll('#demo [data-time]')];
  let pendingTime = 0;
  let slowLoad;

  function status(text, failed = false) {
    clearTimeout(slowLoad);
    notice.hidden = !text;
    message.textContent = text;
    retry.hidden = !failed;
    if (text && !failed) slowLoad = setTimeout(() => { retry.hidden = false; }, 8000);
  }
  function showPlayer() {
    start.hidden = true;
    video.controls = true;
  }
  function showPoster() {
    status('');
    video.controls = false;
    start.hidden = false;
  }
  function failed() {
    showPlayer();
    status('Unable to play video.', true);
  }
  function updateChapters() {
    const t = video.ended ? 0 : video.currentTime;
    for (const [i, button] of chapters.entries()) {
      const active = t >= +button.dataset.time && (!chapters[i+1] || t < +chapters[i+1].dataset.time);
      button.setAttribute('aria-pressed', String(active));
    }
  }
  function play(time, reload = false) {
    pendingTime = time;
    showPlayer();
    if (reload || video.error) video.load();
    if (time !== video.currentTime) video.currentTime = time;
    if (video.paused || video.seeking) status('Loading video…');
    video.play().then(() => status('')).catch(err => {
      if (err.name !== 'AbortError') failed();
    });
    const bounds = film.getBoundingClientRect();
    const headerHeight = document.querySelector('header').offsetHeight;
    if (bounds.top < headerHeight || bounds.bottom > innerHeight) {
      const panel = document.querySelector('#demo');
      if (panel.offsetHeight + headerHeight <= innerHeight) panel.scrollIntoView();
      else film.scrollIntoView({block:'center'});
    }
  }
  start.onclick = () => play(0);
  retry.onclick = () => play(video.currentTime || pendingTime, true);
  chapters.forEach(button => button.onclick = () => play(+button.dataset.time));
  document.querySelector('[data-demo]').onclick = event => {
    event.preventDefault();
    play(video.ended ? 0 : video.currentTime);
    if (location.hash !== '#demo') {
      try { history.pushState(null, '', '#demo'); } catch { location.hash = 'demo'; }
    }
  };
  video.onplay = () => {
    showPlayer();
    document.querySelector('#comparison')?.pause();
    updateChapters();
  };
  video.onwaiting = () => { if (!video.paused) status('Loading video…'); };
  video.onplaying = () => status('');
  video.onpause = () => { if (!video.error) status(''); };
  video.onerror = failed;
  video.ontimeupdate = updateChapters;
  video.onended = () => { showPoster(); updateChapters(); };
  // Native controls remain available until the custom button is wired up.
  if (video.error) failed();
  else if (video.paused && !video.currentTime) showPoster();
  if ('IntersectionObserver' in window) {
    let visible = false;
    new IntersectionObserver(([entry]) => {
      if (visible && !entry.isIntersecting && !document.fullscreenElement && !document.pictureInPictureElement) video.pause();
      visible = entry.isIntersecting;
    }).observe(video);
  }
})();
