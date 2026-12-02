// Highlights the chapter you are reading in the contents list.
(() => {
  const links = [...document.querySelectorAll('.toc a')];
  const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
  const obs = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      links.forEach((a) => a.classList.remove('on'));
      byId.get(e.target.id)?.classList.add('on');
    }
  }, { rootMargin: '-20% 0px -70% 0px' });
  document.querySelectorAll('.chap').forEach((s) => obs.observe(s));
})();
