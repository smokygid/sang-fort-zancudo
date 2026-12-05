document.addEventListener('DOMContentLoaded', () => {

  /* AUTHENTICATED PROFILE LINK */
  const profileLink = document.querySelector('.menu a.menu-login');
  if (profileLink) {
    fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Accept': 'application/json' }
    })
      .then(response => response.ok ? response.json() : null)
      .then(result => {
        if (!result || result.authenticated !== true || !result.soldier) return;
        const serviceNumber = result.soldier.serviceNumber || 'ОСОБОВИЙ СКЛАД';
        profileLink.href = '/cabinet/dashboard/';
        profileLink.textContent = 'ПРОФІЛЬ · ' + serviceNumber;
        profileLink.classList.add('menu-profile-authenticated');
        profileLink.setAttribute('aria-label', 'Відкрити особистий кабінет, ' + serviceNumber);
        profileLink.title = 'Ви авторизовані. Відкрити особистий кабінет';
      })
      .catch(() => {
        // При тимчасовій помилці перевірки залишаємо посилання входу.
      });
  }


  /* =========================================
     МОБИЛЬНОЕ МЕНЮ
  ========================================= */

  const menuButton = document.querySelector('.menu-toggle');
  const menu = document.querySelector('.menu');

  if (menuButton && menu) {
    menuButton.addEventListener('click', () => {
      menu.classList.toggle('open');
      menuButton.classList.toggle('active');

      const expanded = menuButton.getAttribute('aria-expanded') === 'true';
      menuButton.setAttribute('aria-expanded', !expanded);
    });

    // Закрытие меню после выбора страницы
    menu.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        menu.classList.remove('open');
        menuButton.classList.remove('active');
        menuButton.setAttribute('aria-expanded', 'false');
      });
    });
  }


  /* =========================================
     АКТИВНАЯ СТРАНИЦА В МЕНЮ
  ========================================= */

  let currentPage = window.location.pathname.split('/').pop();

  // Если открыта главная
  if (!currentPage || currentPage === '') {
    currentPage = 'index.html';
  }

  document.querySelectorAll('.menu a').forEach(link => {
    const linkPage = link.getAttribute('href');

    if (linkPage === currentPage) {
      link.classList.add('active');
    }
  });


  /* =========================================
     АВТОМАТИЧЕСКИЙ ГОД У ФУТЕРІ
  ========================================= */

  document.querySelectorAll('[data-year]').forEach(element => {
    element.textContent = new Date().getFullYear();
  });


  /* =========================================
     ПЛАВНА ПРОКРУТКА
  ========================================= */

  document.querySelectorAll('a[href^="#"]').forEach(link => {

    link.addEventListener('click', event => {

      const targetId = link.getAttribute('href');

      if (!targetId || targetId === '#') {
        return;
      }

      const target = document.querySelector(targetId);

      if (target) {
        event.preventDefault();

        target.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }

    });

  });


  /* =========================================
     АНИМАЦИЯ ПОЯВЛЕНИЯ БЛОКОВ
  ========================================= */

  const animatedElements = document.querySelectorAll(
    '.card, .unit-card, .rank-card, .step, .news-card, .contact-card'
  );

  if ('IntersectionObserver' in window && animatedElements.length) {

    const observer = new IntersectionObserver(
      entries => {

        entries.forEach(entry => {

          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }

        });

      },
      {
        threshold: 0.12
      }
    );

    animatedElements.forEach(element => {
      observer.observe(element);
    });

  }


  /* =========================================
     ЗАХИСТ ВІД ПОМИЛКИ З ПОСИЛАННЯМИ
  ========================================= */

  document.querySelectorAll('a').forEach(link => {

    const href = link.getAttribute('href');

    if (!href) {
      return;
    }

    // Поки що не показуємо помилку для службових #
    if (href === '#') {
      link.addEventListener('click', event => {
        event.preventDefault();
      });
    }

  });



  /* =========================================
     SEASONAL THEME — calendar-based, public pages only
  ========================================= */
  const now = new Date();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const year = now.getFullYear();

  let season = 'winter';
  if (month >= 3 && month <= 5) season = 'spring';
  else if (month >= 6 && month <= 8) season = 'summer';
  else if (month >= 9 && month <= 11) season = 'autumn';

  let holiday = '';
  let seasonalMessage = 'FORT ZANCUDO • СЕЗОННИЙ РЕЖИМ';

  if (month === 11 && day >= 23 && day <= 27) {
    holiday = 'thanksgiving';
    seasonalMessage = 'THANKSGIVING • ЧАС ПОДЯКИ ТА ЄДНОСТІ';
  } else if (month === 12 && day >= 20 && day <= 26) {
    holiday = 'christmas';
    seasonalMessage = 'CHRISTMAS SEASON • СВЯТКОВИЙ ПЕРІОД';
  } else if ((month === 12 && day >= 29) || (month === 1 && day <= 2)) {
    holiday = 'new-year';
    seasonalMessage = 'NEW YEAR • НОВИЙ РІК — НОВІ ЗАВДАННЯ';
  } else if (season === 'winter') {
    seasonalMessage = 'ЗИМОВИЙ РЕЖИМ • FORT ZANCUDO';
  } else if (season === 'autumn') {
    seasonalMessage = 'ОСІННІЙ РЕЖИМ • FORT ZANCUDO';
  } else if (season === 'spring') {
    seasonalMessage = 'ВЕСНЯНИЙ РЕЖИМ • FORT ZANCUDO';
  } else {
    seasonalMessage = 'ЛІТНІЙ РЕЖИМ • FORT ZANCUDO';
  }

  document.body.dataset.season = season;

  /* Winter snowfall inside the shared navigation menu */
  if (season === 'winter') {
    document.querySelectorAll('.menu').forEach(menu => {
      if (menu.querySelector('.sang-menu-snow')) return;

      const snowLayer = document.createElement('div');
      snowLayer.className = 'sang-menu-snow';
      snowLayer.setAttribute('aria-hidden', 'true');

      for (let i = 0; i < 28; i++) {
        const flake = document.createElement('span');
        flake.className = 'sang-menu-snow__flake';
        flake.style.setProperty('--snow-left', (Math.random() * 100).toFixed(2) + '%');
        flake.style.setProperty('--snow-size', (2 + Math.random() * 3).toFixed(1) + 'px');
        flake.style.setProperty('--snow-duration', (4.5 + Math.random() * 5).toFixed(2) + 's');
        flake.style.setProperty('--snow-delay', (-Math.random() * 9).toFixed(2) + 's');
        flake.style.setProperty('--snow-drift', (Math.random() * 24 - 12).toFixed(1) + 'px');
        flake.style.setProperty('--snow-opacity', (0.45 + Math.random() * 0.45).toFixed(2));
        snowLayer.appendChild(flake);
      }

      menu.appendChild(snowLayer);
    });
  }
  if (holiday) document.body.dataset.holiday = holiday;

  const seasonalBar = document.createElement('div');
  seasonalBar.className = 'seasonal-bar';
  seasonalBar.setAttribute('role', 'note');
  seasonalBar.innerHTML = '<span class="seasonal-bar__mark" aria-hidden="true">◆</span><span>' +
    seasonalMessage + '</span>';
  const siteHeader = document.querySelector('header');
  if (siteHeader && siteHeader.parentNode) {
    siteHeader.parentNode.insertBefore(seasonalBar, siteHeader.nextSibling);
  } else {
    document.body.insertBefore(seasonalBar, document.body.firstChild);
  }


});
