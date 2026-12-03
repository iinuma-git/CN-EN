const navigationItems = [
  { label: 'セカンドページ', href: '/second/' },
  { label: 'ダミーテキスト', href: '/hoge/' },
  { label: 'ダミーテキスト', href: '/hoge/' },
  { label: 'ダミーテキスト', href: '/hoge/' },
  { label: 'ダミーテキスト', href: '/hoge/' },
  { label: 'ダミーテキスト', href: '/hoge/' },
  { label: 'ダミーテキスト', href: '/hoge/' },
  { label: 'ダミーテキスト', href: '/hoge/' },
];

const renderNavigationItems = () => navigationItems
  .map(({ label, href }) => `<li><a href="${href}">${label}</a></li>`)
  .join('');

const renderHeader = () => `
  <header class="header-area">
    <div class="header-wrap">
      <h1 class="header-logo">
        <a href="/"><img src="https://placehold.jp/350x24.png" alt=""></a>
      </h1>
      <div class="header-btn" role="button"></div>
    </div>

    <div class="header-nav">
      <ul class="header-nav-list">${renderNavigationItems()}</ul>

      <div class="header-recruit">
        <img class="header-recruit-logo" src="https://placehold.jp/120x65.png" alt="">
        <a class="header-recruit-link" href="/recruit/" target="_blank" rel="noopener noreferrer"><span>リクルートサイト</span></a>
      </div>
    </div>
  </header>
`;

const renderFooter = () => `
  <footer class="footer-area">
    <div class="footer-wrap">
      <div class="footer-recruit">
        <img class="footer-recruit-logo" src="https://placehold.jp/140x76.png" alt="">
        <a class="footer-recruit-link" href="/recruit/" target="_blank" rel="noopener noreferrer"><span>リクルートサイト</span></a>
      </div>

      <div class="footer-nav">
        <ul class="footer-nav-list">${renderNavigationItems()}</ul>
      </div>
    </div>
    <div class="footer-copy">
      <p>footer-copy-text</p>
    </div>
    
    <div class="footer-page-top">
      <a href="#">
    </div>
  </footer>
`;

const renderBg = () => `
  <div class="c-bg">
    <video autoplay muted loop playsinline>
      <source src="/assets/video/sample.mp4" type="video/mp4">
    </video>
  </div>
`

const renderCommonParts = () => {
  const headerContainer = document.querySelector<HTMLElement>('[data-common="header"]');
  const footerContainer = document.querySelector<HTMLElement>('[data-common="footer"]');
  const bgContainer = document.querySelector<HTMLElement>('[data-common="bg"]');

  if (headerContainer) {
    headerContainer.outerHTML = renderHeader();
  }

  if (footerContainer) {
    footerContainer.outerHTML = renderFooter();
  }

  if (bgContainer) {
    bgContainer.outerHTML = renderBg();
  }
};

const initializeSmoothScroll = () => {
  const smoothScrollLinks = document.querySelectorAll('a[href^="#"]:not([href="#"])');

  smoothScrollLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const href = link.getAttribute('href');
      if (href) {
        const targetElement = document.querySelector(href);
        if (targetElement) {
          targetElement.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }
      }
    });
  });
};

const initializeHeaderMenu = () => {
  const headerButton = document.querySelector<HTMLElement>('.header-btn');
  const headerNav = document.querySelector<HTMLElement>('.header-nav');

  if (!headerButton || !headerNav) {
    return;
  }

  const closeHeaderMenu = () => {
    headerNav.classList.remove('is-open');
    headerButton.setAttribute('aria-expanded', 'false');
    headerButton.setAttribute('aria-label', 'メニューを開く');
  };

  const toggleHeaderMenu = () => {
    const isOpen = headerNav.classList.toggle('is-open');
    headerButton.setAttribute('aria-expanded', String(isOpen));
    headerButton.setAttribute('aria-label', isOpen ? 'メニューを閉じる' : 'メニューを開く');
  };

  headerButton.addEventListener('click', toggleHeaderMenu);
  headerNav.addEventListener('click', closeHeaderMenu);
  document.addEventListener('click', (event) => {
    if (
      event.target instanceof Node
      && !headerButton.contains(event.target)
      && !headerNav.contains(event.target)
    ) {
      closeHeaderMenu();
    }
  });
  headerButton.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleHeaderMenu();
    }
  });
};



// ここからinview

const initializeVisible = () => {
  const targets = document.querySelectorAll('.js-inview');
  const options = {
    root: null,
    rootMargin: '-10% 0px',
    threshold: 0
  };
  const addClassName = 'is-visible';

  function addClass(entries: IntersectionObserverEntry[]) {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add(addClassName);
        observer.unobserve(entry.target);
      }
    });
  }
  const observer = new IntersectionObserver(addClass, options);

  targets.forEach(target => {
    observer.observe(target);
  });
}


document.addEventListener('DOMContentLoaded', () => {
  renderCommonParts();
  initializeSmoothScroll();
  initializeHeaderMenu();
  initializeVisible();
});